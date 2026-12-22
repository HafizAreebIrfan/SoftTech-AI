import { IApi } from "../../../../domain/types/company.types";
import { MultipartApiConfigError, validateMultipartApiConfig } from "../../../../domain/utils/multipartApiConfig";
import { buildMultipartApiUrl, buildMultipartForm, multipartHeaders } from "./multipartForm";
import { MultipartRequestError, requireMultipartWorkspaceAccess, type ApiTestObservation } from "./multipartRequestFiles";
import {
  NormalizedAuthType,
  IUserAuthRequiredNotice,
} from "../../../../domain/types/oauthConnection.types";
import {
  getAccessToken,
  getUserAccessToken,
  invalidateToken,
} from "../../../../application/services/oauth/OAuthTokenService";
import { env } from "../../../../infrastructure/config/env";
import { resolveMcpUserId } from "../../../middlewares/McpMiddleware/mcpUserAuthMiddleware";
import { mcpRequestContext } from "../../../../adapters/http/controllers/mcp/mcptransportlayer";
import {
  SearchRecoveryInfo,
  isEmptyResult,
  detectSearchParam,
  detectFilterParams,
  buildRelaxedQueries,
  toggleNumber,
} from "./searchrecovery";

const HTTP_METHODS_WITH_BODY = ["POST", "PUT", "PATCH", "DELETE"];

export const createUserAuthRequiredNotice = (
  companyId: string,
  apiId: string,
  connectUrl: string,
): IUserAuthRequiredNotice => ({
  isAuthRequired: true,
  companyId,
  apiId,
  connectUrl,
  message: "User authorization is required to access this API.",
});

export const isUserAuthRequiredNotice = (
  error: any,
): error is IUserAuthRequiredNotice => {
  return error && typeof error === "object" && error.isAuthRequired === true;
};

export const normalizeAuthType = (
  authType?: string,
  flow?: string,
): NormalizedAuthType => {
  if (!authType) return "NONE";
  const normalized = authType
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

  if (
    normalized === "oauthuser" ||
    normalized === "useroauth" ||
    normalized === "oauthcode" ||
    normalized === "oauthpkce" ||
    flow === "authorization_code"
  ) {
    return "OAUTH_USER";
  }

  if (normalized === "bearer" || normalized === "bearertoken") {
    return "BEARER";
  }

  if (normalized === "apikey" || normalized === "api_key") {
    return "API_KEY";
  }

  if (["oauth", "oauth2", "oauth20"].includes(normalized)) {
    return "OAUTH";
  }

  return "NONE";
};

export const sanitizeResponseBody = (body: string): string => {
  if (!body) return "";

  return body
    .replace(/"access_token"\s*:\s*"[^"]+"/gi, '"access_token":"[REDACTED]"')
    .replace(/"client_secret"\s*:\s*"[^"]+"/gi, '"client_secret":"[REDACTED]"')
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [REDACTED]");
};

/**
 * Public entry point. Executes the registered API and, for read-only (GET)
 * searches that come back empty, transparently retries with progressively
 * relaxed query terms (see searchrecovery.ts). Generic for every company and
 * entity type — nothing here is product-specific.
 *
 * When `recovery` is supplied it is populated so the caller can tell the model
 * what happened (exact hit, relaxed match, or genuinely empty).
 */
export const callRegisteredApi = async (
  companyId: string,
  apiId: string,
  api: IApi,
  input: any,
  req?: any,
  recovery?: SearchRecoveryInfo,
  signal?: AbortSignal,
) => {
  if (api.bodyMode === "multipart") return executeMultipartCall(companyId, api, input, req, signal);
  // Air Pollution is an exact coordinate lookup, not a search that can be relaxed.
  const openWeatherUrl = resolveOpenWeatherAirPollutionUrl(api);
  if (openWeatherUrl) {
    const url = buildOpenWeatherAirPollutionUrl(openWeatherUrl, api, input);
    // Preserve any saved authorization without sending the MCP session's token to OpenWeather.
    const headers = await buildHeaders(companyId, apiId, api, false, req, false);
    if (isUserAuthRequiredNotice(headers)) return headers;
    return executeOpenWeatherAirPollutionCall(url, headers, signal);
  }
  const method = (api.method || "GET").toUpperCase();
  const isEmpty = (value: unknown) => isEmptyResult(value, api.apiSchema?.dataPath);

  // First attempt: exactly what the model asked for.
  const firstResult = await executeApiCall(companyId, apiId, api, input, req);

  // Only relax read-only searches. Auth notices, write ops, and non-empty
  // results all pass straight through untouched.
  if (
    method !== "GET" ||
    isUserAuthRequiredNotice(firstResult) ||
    !isEmpty(firstResult)
  ) {
    return firstResult;
  }

  // Try singular/plural variants of filter-like path parameter values.
  // Many APIs use singular endpoints (/api/vehicle) but the model sends
  // plural values (/api/vehicles). Try toggling path param values between
  // singular and plural before falling back to query relaxation.
  const singularResult = await trySingularPathParams(
    api,
    input,
    companyId,
    apiId,
    req,
  );
  if (singularResult !== undefined) {
    if (recovery) {
      recovery.recovered = true;
      recovery.effectiveQuery = "(singular/plural path variant)";
    }
    return singularResult;
  }

  // Step 3: Try dropping filter/category params when a filter-only API
  // returns empty. E.g. category="vehicles" returns nothing → try without
  // the category filter to get the full catalog. Also tries singular form
  // of the filter value (vehicles → vehicle) and promoting the filter value
  // to a search query if the API has a search param.
  const filters = detectFilterParams(api, input);
  const search = detectSearchParam(api, input);
  if (filters.length > 0) {
    for (const filter of filters) {
      // 3a: Try singular form of the filter value
      const singular = toggleNumber(filter.value);
      if (singular && singular !== filter.value) {
        console.log(
          `[API Handler] Trying singular filter: ${filter.key}="${filter.value}" → "${singular}"`,
        );
        const singularResult = await executeApiCall(
          companyId,
          apiId,
          api,
          withFilterValue(input, filter, singular),
          req,
        );
        if (isUserAuthRequiredNotice(singularResult)) return singularResult;
        if (!isEmpty(singularResult)) {
          if (recovery) {
            recovery.recovered = true;
            recovery.effectiveQuery = `(singular filter: ${filter.key}=${singular})`;
          }
          return singularResult;
        }
      }

      // 3b: Drop the filter entirely → return full catalog
      console.log(
        `[API Handler] Dropping filter: ${filter.key}="${filter.value}" → (empty)`,
      );
      const dropResult = await executeApiCall(
        companyId,
        apiId,
        api,
        withFilterValue(input, filter, ""),
        req,
      );
      if (isUserAuthRequiredNotice(dropResult)) return dropResult;
      if (!isEmpty(dropResult)) {
        if (recovery) {
          recovery.recovered = true;
          recovery.effectiveQuery = `(dropped filter: ${filter.key})`;
        }
        return dropResult;
      }

      // 3c: If API also has a search param, promote filter value to search query
      if (search) {
        console.log(
          `[API Handler] Promoting filter value to search: ${search.key}="${filter.value}"`,
        );
        const promotedResult = await executeApiCall(
          companyId,
          apiId,
          api,
          withSearchValue(input, search, filter.value),
          req,
        );
        if (isUserAuthRequiredNotice(promotedResult)) return promotedResult;
        if (!isEmpty(promotedResult)) {
          if (recovery) {
            recovery.recovered = true;
            recovery.effectiveQuery = `(promoted filter to search: ${search.key}=${filter.value})`;
          }
          return promotedResult;
        }
      }
    }
  }

  if (!search) {
    // Empty, but there is no free-text query to loosen (e.g. a pure filter).
    if (recovery) recovery.empty = true;
    return firstResult;
  }

  for (const candidate of buildRelaxedQueries(search.value)) {
    const relaxedResult = await executeApiCall(
      companyId,
      apiId,
      api,
      withSearchValue(input, search, candidate),
      req,
    );

    if (isUserAuthRequiredNotice(relaxedResult)) return relaxedResult;

    if (!isEmpty(relaxedResult)) {
      if (recovery) {
        recovery.recovered = true;
        recovery.originalQuery = search.value;
        recovery.effectiveQuery = candidate; // "" => query dropped, full list
      }
      return relaxedResult;
    }
  }

  // Even dropping the query entirely returned nothing.
  if (recovery) {
    recovery.empty = true;
    recovery.originalQuery = search.value;
  }
  return firstResult;
};

/**
 * Returns a shallow copy of the tool input with the detected search parameter
 * overridden. An empty string omits the parameter (buildApiUrl skips blank
 * values), which asks the upstream API for the full list/catalog.
 */
const withSearchValue = (
  input: any,
  search: { key: string; inputName: string },
  value: string,
): any => {
  const base = input && typeof input === "object" ? { ...input } : {};
  base[search.inputName] = value;
  base[search.key] = value;

  if (base.params && typeof base.params === "object") {
    base.params = {
      ...base.params,
      [search.inputName]: value,
      [search.key]: value,
    };
  }
  return base;
};

/**
 * Returns a shallow copy of the tool input with the detected filter parameter
 * overridden. An empty string omits the parameter (buildApiUrl skips blank
 * values), which asks the upstream API for the full list without the filter.
 */
const withFilterValue = (
  input: any,
  filter: { key: string; inputName: string },
  value: string,
): any => {
  const base = input && typeof input === "object" ? { ...input } : {};
  base[filter.inputName] = value;
  base[filter.key] = value;

  if (base.params && typeof base.params === "object") {
    base.params = {
      ...base.params,
      [filter.inputName]: value,
      [filter.key]: value,
    };
  }
  return base;
};

const apiTestResponseLimit = 256 * 1024;

async function readBoundedJson(body: ReadableStream<Uint8Array>): Promise<unknown> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > apiTestResponseLimit) throw new Error();
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
    return text.trim() ? JSON.parse(text) : undefined;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function reportedFailure(result: unknown): boolean {
  if (!result || typeof result !== "object" || Array.isArray(result)) return false;
  const { success, ok, error, errors, status } = result as Record<string, unknown>;
  const hasErrors = Array.isArray(errors) ? errors.length > 0 : Boolean(errors);
  return success === false || ok === false || Boolean(error) || hasErrors || /^(failed|failure|error)$/i.test(String(status || ""));
}

async function checkMultipartResponse(response: Response, apiTest?: ApiTestObservation) {
  if (response.status === 202) {
    await response.body?.cancel().catch(() => {});
    throw new MultipartRequestError("The upstream API accepted the request (HTTP 202), but completion is not confirmed. Check the destination before sending it again.", 202);
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new MultipartRequestError(`The upstream API rejected the upload (HTTP ${response.status}). Check the saved credentials and request fields before trying again.`, response.status);
  }
  const contentType = response.headers.get("content-type") || "";
  if (!response.body) return;
  if (!/\bjson\b/i.test(contentType)) {
    await response.body.cancel().catch(() => {});
    return;
  }
  let result: unknown;
  try {
    result = await readBoundedJson(response.body);
  } catch {
    if (apiTest) apiTest.outcome = "unverified";
    throw new MultipartRequestError("The upload response could not be verified. Check the destination before sending it again.", 502);
  }
  if (reportedFailure(result)) {
    throw new MultipartRequestError("The upstream API reported an unsuccessful upload. Check the destination and request fields before trying again.", 422);
  }
  if (apiTest && isUserAuthRequiredNotice(result)) apiTest.outcome = "authentication";
}

async function savedUpstreamHeaders(api: IApi, signal: AbortSignal, multipart = true) {
  const headers: Record<string, string> = Object.create(null);
  headers.Accept = "application/json";
  for (const row of normalizeConfiguredParameters(api.headers)) {
    if (multipart && row.isDynamic === true) throw new MultipartRequestError("Multipart requests require saved, static headers.");
    if (!multipart && row.isDynamic === true) continue;
    if (typeof row.key === "string" && typeof row.value === "string" && row.value.trim()) headers[row.key.trim()] = row.value.trim();
  }
  const savedContentType = Object.entries(headers).find(([name]) => /^content-type$/i.test(name))?.[1];
  const result = multipartHeaders(headers);
  if (!multipart && savedContentType) result["Content-Type"] = savedContentType;
  const auth = normalizeAuthType(api.authType, (api.oauth as any)?.flow);
  const setHeader = (name: string, value: string) => {
    for (const key of Object.keys(result)) if (key.toLowerCase() === name.toLowerCase()) delete result[key];
    result[name] = value;
  };
  const savedAuthorization = Object.entries(result).find(([key]) => key.toLowerCase() === "authorization")?.[1];
  const basic = /^basic(?:\s*auth)?$/i.test(api.authType || "");
  if (auth === "OAUTH_USER" || api.requiresAuth && auth === "NONE" && !basic) {
    throw new MultipartRequestError("This upload requires per-user upstream authorization, which isn’t supported for Form data yet. Use an API with saved workspace credentials.", 403);
  }
  if (auth === "BEARER") {
    if (api.bearerToken) setHeader("Authorization", `Bearer ${api.bearerToken}`);
    else if (!savedAuthorization || !/^Bearer\s+\S+$/i.test(savedAuthorization)) throw new MultipartRequestError("Save the API’s upstream Bearer token before uploading.");
  } else if (auth === "API_KEY") {
    const name = api.authHeader?.trim() || "x-api-key";
    if (!Object.hasOwn(multipartHeaders({ [name]: "" }), name)) throw new MultipartRequestError("Choose a valid API key header for the upload.");
    if (api.apiKey) setHeader(name, api.apiKey);
    else if (!Object.entries(result).some(([key, value]) => key.toLowerCase() === name.toLowerCase() && value)) throw new MultipartRequestError("Save the API’s upstream key before uploading.");
  } else if (auth === "OAUTH") {
    let token: string;
    try { token = await getAccessToken(api.oauth, false, api.name, signal); }
    catch { throw new MultipartRequestError("The saved upstream OAuth credentials could not authorize this upload.", 403); }
    setHeader("Authorization", `Bearer ${token}`);
  } else if (basic) {
    if (api.apiKey && /^Basic\s+\S+$/i.test(api.apiKey) && !savedAuthorization) setHeader("Authorization", api.apiKey);
    else if (!/^Basic\s+\S+$/i.test(savedAuthorization || "")) throw new MultipartRequestError("Save the API’s Basic credentials before uploading.");
  }
  if (Object.values(result).some((value) => /\{\{[^}]+\}\}|\$\{[^}]+\}/.test(value))) {
    throw new MultipartRequestError("Resolve the placeholder in the saved headers or credentials before uploading.");
  }
  return result;
}

function responseOutcome(status: number): ApiTestObservation["outcome"] {
  return status === 202 ? "unverified" : status === 401 || status === 403 ? "authentication" : "rejected";
}

async function observeApiTestResponse(response: Response, method: string, dataPath: unknown, test: ApiTestObservation) {
  test.httpStatus = response.status;
  const jsonBody = response.ok && response.status !== 202 && /\bjson\b/i.test(response.headers.get("content-type") || "")
    ? response.body : null;
  if (!jsonBody) {
    await response.body?.cancel().catch(() => {});
    test.outcome = !response.ok || response.status === 202 ? responseOutcome(response.status)
      : method === "GET" && response.status !== 204 && response.status !== 205 && (!response.body || response.headers.get("content-length") === "0")
        ? "empty" : "confirmed";
    return;
  }
  try {
    const payload = await readBoundedJson(jsonBody);
    test.outcome = isUserAuthRequiredNotice(payload) ? "authentication" : reportedFailure(payload) ? "rejected"
      : method === "GET" && isEmptyResult(payload, dataPath) ? "empty" : "confirmed";
  } catch {
    test.outcome = "unverified";
  }
}

async function executeOpenWeatherAirPollutionCall(
  url: URL, headers: Record<string, string>, requestSignal?: AbortSignal,
): Promise<unknown> {
  const timeout = AbortSignal.timeout(25_000);
  let response: Response;
  try {
    response = await fetch(url.toString(), {
      method: "GET",
      headers,
      signal: requestSignal ? AbortSignal.any([requestSignal, timeout]) : timeout,
      // Do not follow redirects from this credential-bearing endpoint.
      redirect: "manual",
    });
  } catch {
    // Error messages from fetch and upstream bodies may contain the credential-bearing URL.
    throw new Error("Failed to fetch OpenWeather Air Pollution.");
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw Object.assign(new Error(`OpenWeather Air Pollution returned HTTP ${response.status}.`), { status: response.status });
  }
  try {
    return response.body ? await readBoundedJson(response.body) : null;
  } catch {
    throw Object.assign(new Error("OpenWeather Air Pollution returned an unreadable response."), { status: 502 });
  }
}

export async function testRegisteredApi(
  companyId: string, api: IApi, input: unknown, test: ApiTestObservation, requestSignal?: AbortSignal,
): Promise<void> {
  const openWeatherUrl = resolveOpenWeatherAirPollutionUrl(api);
  if (api.bodyMode === "multipart") {
    try {
      await executeMultipartCall(companyId, api, input, undefined, requestSignal, test);
      test.outcome ??= "confirmed";
    } catch (error) {
      test.outcome ??= test.httpStatus !== undefined ? responseOutcome(test.httpStatus)
        : error instanceof MultipartRequestError && error.status === 403 ? "authentication" : "invalid-input";
    }
    return;
  }
  const method = (api.method || "GET").toUpperCase();
  let url: URL;
  let body: string | undefined;
  try {
    if (!["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].includes(method)) throw new Error();
    url = openWeatherUrl ? buildOpenWeatherAirPollutionUrl(openWeatherUrl, api, input) : buildApiUrl(api, input, true);
    if (HTTP_METHODS_WITH_BODY.includes(method)) {
      const payload = buildRequestBody(api, input, true);
      if (Object.keys(payload).length > 0) body = JSON.stringify(payload);
    }
  } catch {
    test.outcome = "invalid-input";
    return;
  }
  const timeout = AbortSignal.timeout(25_000);
  const signal = requestSignal ? AbortSignal.any([requestSignal, timeout]) : timeout;
  let headers: Record<string, string>;
  try {
    headers = await savedUpstreamHeaders(api, signal, false);
  } catch {
    test.outcome = "authentication";
    return;
  }
  if (body) headers["Content-Type"] = "application/json";
  let response: Response;
  try {
    response = await fetch(url.toString(), { method, headers, body, signal, redirect: "manual" });
  } catch {
    test.outcome = "no-response";
    return;
  }
  await observeApiTestResponse(response, method, openWeatherUrl ? "list" : api.apiSchema?.dataPath, test);
}

async function executeMultipartCall(
  companyId: string, api: IApi, input: unknown, req?: any, requestSignal?: AbortSignal, apiTest?: ApiTestObservation,
) {
  requireMultipartWorkspaceAccess(companyId, req?.headers?.authorization, env.JWT_SECRET);
  let fields: NonNullable<ReturnType<typeof validateMultipartApiConfig>>;
  try { fields = validateMultipartApiConfig(api) || []; }
  catch (error) {
    if (error instanceof MultipartApiConfigError) throw new MultipartRequestError(error.message);
    throw error;
  }
  const url = buildMultipartApiUrl(api, normalizeConfiguredParameters(api.params), input);
  const timeout = AbortSignal.timeout(25_000);
  const signal = requestSignal ? AbortSignal.any([requestSignal, timeout]) : timeout;
  const form = () => buildMultipartForm(companyId, fields, input, signal);
  const testBody = apiTest && await form();
  const headers = await savedUpstreamHeaders(api, signal);
  const body = testBody || await form();
  let response: Response;
  try {
    response = await fetch(url, { method: String(api.method).trim().toUpperCase(), headers, body, signal, redirect: apiTest ? "manual" : "error" });
  } catch {
    if (apiTest) apiTest.outcome = "no-response";
    throw new MultipartRequestError("The upload outcome is unknown. SoftTech did not retry. Check the destination before sending it again.", 502);
  }
  if (apiTest) apiTest.httpStatus = response.status;
  await checkMultipartResponse(response, apiTest);
  return { httpStatus: response.status };
}

const executeApiCall = async (
  companyId: string,
  apiId: string,
  api: IApi,
  input: any,
  req?: any,
) => {
  const url = buildApiUrl(api, input);
  const method = (api.method || "GET").toUpperCase();

  const headerResult = await buildHeaders(companyId, apiId, api, false, req);

  if (isUserAuthRequiredNotice(headerResult)) {
    return headerResult;
  }

  const headers = headerResult as Record<string, string>;

  const options: RequestInit = {
    method,
    headers: { ...headers },
  };

  if (HTTP_METHODS_WITH_BODY.includes(method)) {
    const bodyPayload = buildRequestBody(api, input);

    if (Object.keys(bodyPayload).length > 0) {
      (options.headers as Record<string, string>)["Content-Type"] =
        "application/json";
      options.body = JSON.stringify(bodyPayload);
    }
  }

  const sentAuthHeader = (options.headers as Record<string, string>)
    ?.Authorization;
  console.log(
    `[API Handler Outgoing] → ${method} ${url.toString()} | Auth: ${sentAuthHeader ? `Bearer (${sentAuthHeader.substring(0, 18)}...)` : "NONE"}`,
    options.body ? `body=${options.body}` : "(no body)",
  );

  let response: Response;

  try {
    response = await fetch(url.toString(), options);
  } catch (error: any) {
    const networkError: any = new Error(
      error?.message || `Unable to connect to ${api.name}.`,
    );

    networkError.status = undefined;
    networkError.responseBody = undefined;

    throw networkError;
  }

  const authType = normalizeAuthType(api.authType, (api.oauth as any)?.flow);

  // Perform at most ONE token refresh retry on HTTP 401 for OAuth APIs
  if (
    response.status === 401 &&
    (authType === "OAUTH" || authType === "OAUTH_USER")
  ) {
    if (authType === "OAUTH") {
      invalidateToken(api.oauth?.tokenUrl, api.oauth?.clientId);
    }

    try {
      const refreshedHeaderResult = await buildHeaders(
        companyId,
        apiId,
        api,
        true,
        req,
      );

      if (isUserAuthRequiredNotice(refreshedHeaderResult)) {
        return refreshedHeaderResult;
      }

      const refreshedHeaders = refreshedHeaderResult as Record<string, string>;

      const retryOptions: RequestInit = {
        ...options,
        headers: { ...refreshedHeaders },
      };

      if (options.body) {
        (retryOptions.headers as Record<string, string>)["Content-Type"] =
          "application/json";
        retryOptions.body = options.body;
      }

      response = await fetch(url.toString(), retryOptions);
    } catch (error: any) {
      const retryNetworkError: any = new Error(
        error?.message || `Unable to connect to ${api.name}.`,
      );

      retryNetworkError.status = undefined;
      retryNetworkError.responseBody = undefined;

      throw retryNetworkError;
    }
  }

  const responseText = await response.text();

  console.log(
    `[API Handler Response] ← ${response.status} ${response.statusText} for ${method} ${url.toString()} | SentAuth: ${sentAuthHeader ? "YES" : "NO"}`,
    response.status === 401
      ? `\n⚠️ [MCP 401 UNAUTHORIZED WARNING] The upstream API rejected the call. Sent Auth Header: ${sentAuthHeader ? "YES" : "NO"} | Body: ${responseText.substring(0, 300)}`
      : "",
    responseText.length > 500
      ? responseText.substring(0, 500) + "..."
      : responseText,
  );

  if (!response.ok) {
    // For GET requests, a 404 means "no results found" — not a fatal error.
    // Return null so search recovery and cross-tool fallback can handle it
    // gracefully instead of showing an error widget to the user.
    const method = (api.method || "GET").toUpperCase();
    if (response.status === 404 && method === "GET") {
      console.log(
        `[API Handler] GET ${url.toString()} returned 404 — treating as empty result`,
      );
      return null;
    }

    const error: any = new Error(
      `Registered API "${api.name}" failed with status ${response.status}`,
    );

    error.status = response.status;
    error.responseBody = sanitizeResponseBody(responseText);

    throw error;
  }

  if (!responseText.trim()) {
    return null;
  }

  try {
    return JSON.parse(responseText);
  } catch {
    return responseText;
  }
};

/**
 * Guards against a very common registration mistake: the company pastes the
 * full request path into BOTH the API's base URL and its endpoint
 * (e.g. baseUrl "https://api.weatherapi.com/v1/forecast.json" and endpoint
 * "/v1/forecast.json"), which would resolve to
 * ".../v1/forecast.json/v1/forecast.json". Removes the duplicated overlap —
 * the endpoint's leading segment(s) that already appear as the base URL's
 * trailing segment(s) — for every company, whatever product it registered.
 */
const dedupeBaseEndpointPath = (basePath: string, endpoint: string): string => {
  const baseSegs = basePath.split("/").filter(Boolean);
  const endSegs = endpoint.split("/").filter(Boolean);
  if (baseSegs.length === 0 || endSegs.length === 0) return endpoint;

  for (
    let overlap = Math.min(baseSegs.length, endSegs.length);
    overlap > 0;
    overlap--
  ) {
    const baseTail = baseSegs.slice(-overlap).join("/");
    const endpointHead = endSegs.slice(0, overlap).join("/");
    if (baseTail === endpointHead) {
      const rest = endSegs.slice(overlap);
      // Return "" (not "/") when nothing is left: a bare "/" resolves to the
      // domain root and would DROP the base URL's path, while an empty
      // relative URL resolves to the full baseUrl.
      return rest.length > 0 ? `/${rest.join("/")}` : "";
    }
  }
  return endpoint;
};

const requiredApiTestValue = (value: unknown) => value !== null && value !== undefined &&
  !(typeof value === "string" && !value.trim());

function exactParameterValue(parameter: any, input: Record<string, unknown>, path = false) {
  const key = cleanParameterKey(parameter.key);
  const name = String(parameter.inputName || "").trim() || key;
  const value = parameter.isDynamic === false ? parameter.value : Object.hasOwn(input, name) ? input[name] : undefined;
  // Registration samples, aliases and inferred values do not satisfy an explicit input.
  if (!requiredApiTestValue(value)) {
    if (path || parameter.required === true) throw new Error("A required API argument is missing.");
    return undefined;
  }
  return value;
}

function encodeApiTestPathValue(value: unknown) {
  if ((typeof value !== "string" && typeof value !== "number") || !requiredApiTestValue(value) || /^\.{1,2}$/.test(String(value))) {
    throw new Error("The registered path requires an explicit destination value.");
  }
  return encodeURIComponent(String(value));
}

const openWeatherAirPollutionOrigin = "https://api.openweathermap.org";
const openWeatherAirPollutionPath = "/data/2.5/air_pollution";

/** Only the documented current Air Pollution GET endpoint has this compatibility rule. */
function resolveOpenWeatherAirPollutionUrl(api: IApi): URL | undefined {
  if ((api.method || "GET").toUpperCase() !== "GET" || api.bodyMode === "multipart") return;
  try {
    const url = new URL(api.baseUrl);
    if (url.origin !== openWeatherAirPollutionOrigin || url.username || url.password || url.hash) return;
    const endpoint = api.endpoint || "";
    if (endpoint.includes("#")) return;
    const queryStart = endpoint.indexOf("?");
    const path = (queryStart < 0 ? endpoint : endpoint.slice(0, queryStart)).replace(/^\//, "");
    if (path.startsWith("/") || path.includes("\\")) return;
    const endpointPath = path ? `/${path}` : "";
    const combinedPath = url.pathname.replace(/\/+$/, "") + dedupeBaseEndpointPath(url.pathname, endpointPath);
    if (combinedPath !== openWeatherAirPollutionPath) return;
    url.pathname = combinedPath;
    if (queryStart >= 0) {
      const query = new URLSearchParams(endpoint.slice(queryStart + 1));
      for (const key of ["lat", "lon", "long", "appid"]) {
        if (query.has(key)) {
          url.searchParams.delete(key);
          for (const value of query.getAll(key)) url.searchParams.append(key, value);
        }
      }
    }
    return url;
  } catch {
    return;
  }
}

export const isOpenWeatherAirPollutionApi = (api: IApi): boolean => Boolean(resolveOpenWeatherAirPollutionUrl(api));

export class OpenWeatherAirPollutionInputError extends Error {}

export const openWeatherCoordinateKey = (key: unknown): "lat" | "lon" | undefined => {
  switch (cleanParameterKey(key).toLowerCase()) {
    case "lat": return "lat";
    case "lon":
    case "long": return "lon";
  }
};

function buildOpenWeatherAirPollutionUrl(url: URL, api: IApi, input: unknown): URL {
  const parameters = normalizeConfiguredParameters(api.params);
  const args = input && typeof input === "object" ? input as Record<string, unknown> : {};
  const argumentName = (parameter: any) => String(parameter.inputName || "").trim() || cleanParameterKey(parameter.key);
  const explicitValue = (parameter: any) => parameter.isDynamic === false ? parameter.value
    : Object.hasOwn(args, argumentName(parameter)) ? args[argumentName(parameter)] : undefined;
  const coordinate = (key: "lat" | "lon", range: number) => {
    const aliases = key === "lat" ? ["lat"] : ["lon", "long"];
    const configured = parameters.filter((parameter) => openWeatherCoordinateKey(parameter.key) === key);
    const values = configured.length ? configured.map(explicitValue).filter((value) => value !== undefined)
      : aliases.flatMap((alias) => url.searchParams.getAll(alias));
    const numbers = values.map((value) => typeof value === "number" ? value
      : typeof value === "string" && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()) ? Number(value) : NaN);
    if (!numbers.length || numbers.some((value) => !Number.isFinite(value) || Math.abs(value) > range || value !== numbers[0])) {
      const name = key === "lat" ? "latitude" : "longitude";
      const names = configured.map(argumentName).join(" or ") || aliases.join(" or ");
      throw new OpenWeatherAirPollutionInputError(`Supply the requested location's ${name} (${names}, ${-range} to ${range}). Do not guess coordinates.`);
    }
    return numbers[0];
  };
  const lat = coordinate("lat", 90);
  const lon = coordinate("lon", 180);
  const appIdParameter = parameters.find((parameter) => cleanParameterKey(parameter.key).toLowerCase() === "appid");
  const appId = appIdParameter ? explicitValue(appIdParameter) : url.searchParams.get("appid");
  if (typeof appId !== "string" || !appId.trim() || /\{[^{}]+\}|\$\{[^}]+\}/.test(appId)) {
    throw new OpenWeatherAirPollutionInputError("OpenWeather Air Pollution requires an appid. Verify the saved API credentials.");
  }
  // OpenWeather Air Pollution only documents lat, lon and appid (no units).
  url.search = new URLSearchParams({ lat: String(lat), lon: String(lon), appid: appId.trim() }).toString();
  return url;
}

const buildApiUrl = (api: IApi, input: any, exact = false): URL => {
  const baseUrl = api.baseUrl.endsWith("/") ? api.baseUrl : `${api.baseUrl}/`;
  // Decode path placeholders separately so saved query values keep their encoding.
  const rawEndpoint = api.endpoint || "";
  const queryStart = rawEndpoint.indexOf("?");
  const endpointTemplate = decodeURIComponent((queryStart < 0 ? rawEndpoint : rawEndpoint.slice(0, queryStart)).replace(/^\//, ""));
  if (exact && (endpointTemplate.startsWith("/") || /[\\?#\x00-\x1f\x7f]/.test(endpointTemplate) ||
      endpointTemplate.split("/").some((segment) => segment === "." || segment === ".."))) {
    throw new Error("The registered endpoint is invalid.");
  }
  let baseBasePath = "";
  try {
    baseBasePath = new URL(baseUrl).pathname;
  } catch {
    baseBasePath = "";
  }
  let endpoint = dedupeBaseEndpointPath(
    baseBasePath,
    `/${endpointTemplate}`.replace(/\/+$/, ""),
  );
  const rawInput = typeof input === "object" && input !== null ? input : {};
  const configuredParams = normalizeConfiguredParameters(api.params);
  const httpMethod = (api.method || "GET").toUpperCase();

  const inputParams =
    rawInput.params && typeof rawInput.params === "object"
      ? rawInput.params
      : {};

  const allInputValues: Record<string, any> = {
    ...getStaticParameterValues(configuredParams),
    ...inputParams,
    ...rawInput,
  };

  for (const parameter of configuredParams) {
    const key = cleanParameterKey(parameter.key);
    if (!key) continue;

    const isPath = isPathParam(api, endpointTemplate, key);
    let value = exact ? exactParameterValue(parameter, rawInput, isPath) : resolveParameterValue(parameter, allInputValues, httpMethod);
    if (value === undefined || value === null || value === "") continue;

    // Conversational tools may format a path input as a slug; diagnostics send it as supplied.
    if (!exact && isPath && typeof value === "string" && /\s/.test(value)) {
      value = value.trim().replace(/['"]/g, "").replace(/\s+/g, "-");
    }

    const encodedValue = exact && isPath ? encodeApiTestPathValue(value) : encodeURIComponent(String(value));
    // Only substitute into the URL path when the parameter is actually a path
    // parameter (inputFieldMap location or endpoint placeholder match).
    // Unconditional substitution previously rewrote /search/jql into
    // /search/project-=-SOFTTECHAI-... when a QUERY param coincidentally
    // matched a path segment name.
    if (isPath) {
      const before = endpoint;
      endpoint = endpoint
        .replace(new RegExp(`\\{${escapeRegExp(key)}\\}`, "gi"), encodedValue)
        .replace(new RegExp(exact ? `(?<=/):${escapeRegExp(key)}(?=/|$)` : `:${escapeRegExp(key)}\\b`, "gi"), encodedValue);
      if (before === endpoint) {
        endpoint = endpoint.replace(
          new RegExp(`(^|/)${escapeRegExp(key)}(/|$)`, "gi"),
          (_, p1, p2) => `${p1}${encodedValue}${p2}`,
        );
      }
    }
  }

  if (exact) {
    const remaining = endpoint.match(/\{[^{}]+\}|(?<=\/):[a-zA-Z0-9_-]+/g) ?? [];
    // The standard tool may advertise a single fallback `id` input. Only use
    // the exact ID the caller supplied, not an alias, default, or guessed ID.
    if (remaining.length === 1 && Object.hasOwn(rawInput, "id")) {
      endpoint = endpoint.replace(/\{[^{}]+\}|(?<=\/):[a-zA-Z0-9_-]+/, encodeApiTestPathValue(rawInput.id));
    } else if (remaining.length) {
      throw new Error("A required API path argument is missing.");
    }
  } else {
    // A widget can call a detail tool with an inferred ID or request all categories.
    const fallbackId = allInputValues.id ?? allInputValues._id ?? allInputValues.packageId ??
      allInputValues.productId ?? allInputValues.itemId ?? allInputValues.categoryname ?? allInputValues.category ?? allInputValues.slug;
    if (fallbackId !== undefined && fallbackId !== null && String(fallbackId) !== "") {
      const remaining = endpoint.match(/\{[^}]+\}|:[a-zA-Z0-9_-]+/g) || [];
      if (remaining.length === 1) {
        let slugVal = String(fallbackId).trim();
        if (/\s/.test(slugVal)) slugVal = slugVal.replace(/['"]/g, "").replace(/\s+/g, "-");
        endpoint = endpoint.replace(/\{[^}]+\}|:[a-zA-Z0-9_-]+/, encodeURIComponent(slugVal));
      }
    }
    if (/(^|\/)categor(?:y|ies)\/(?:all|all-categories|\{\w+\}|:\w+)?$/i.test(endpoint)) {
      endpoint = endpoint.replace(/\/?categor(?:y|ies)\/(?:all|all-categories|\{\w+\}|:\w+)?$/i, "");
    }
  }

  if ((!exact && /:[a-zA-Z0-9_-]+/.test(endpoint)) || /{[^}]+}/.test(endpoint)) {
    throw new Error(`Missing required path parameter for ${api.name || "API"}`);
  }

  // When the dedupe consumed the whole endpoint, the registered baseUrl
  // already contains the full request path — resolve against it as-is
  // (without the appended trailing slash, which many APIs reject).
  const url = exact ? new URL(api.baseUrl) : endpoint
    ? new URL(endpoint, baseUrl)
    : new URL(api.baseUrl.replace(/\/+$/, ""));
  if (exact) {
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.hash) {
      throw new Error("The registered endpoint is invalid.");
    }
    // The saved base may contain a path prefix. Keep that prefix (deduping any
    // overlap above) and preserve an intentional trailing slash.
    const savedPath = queryStart < 0 ? rawEndpoint : rawEndpoint.slice(0, queryStart);
    if (endpoint) url.pathname = url.pathname.replace(/\/+$/, "") + endpoint;
    if (savedPath.endsWith("/") && !url.pathname.endsWith("/")) url.pathname += "/";
  }
  if (queryStart >= 0) url.search = rawEndpoint.slice(queryStart + 1);

  for (const parameter of configuredParams) {
    const key = cleanParameterKey(parameter.key);
    if (!key) continue;

    const isPathParameter = isPathParam(api, endpointTemplate, key);
    if (isPathParameter) continue;

    const value = exact ? exactParameterValue(parameter, rawInput) : resolveParameterValue(parameter, allInputValues, httpMethod);
    if (value === undefined || value === null || String(value).trim() === "") {
      if (exact && /[{}]/.test(url.searchParams.get(key) || "")) throw new Error("A required API query argument is missing.");
      continue;
    }

    url.searchParams.set(key, String(value));
  }
  if (exact) {
    if ([...url.searchParams.values()].some((value) => /\{\{[^}]+\}\}|^\{[^{}]+\}$/.test(value))) {
      throw new Error("The registered query contains an unresolved placeholder.");
    }
    return url;
  }

  // Forward dynamic arguments (e.g. city, seats, limit, category, etc.) generated by the model
  // as query parameters for GET/HEAD/DELETE calls if they weren't explicitly pre-configured.
  const method = (api.method || "GET").toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "DELETE") {
    const internalKeys = new Set([
      "user_raw_prompt",
      "inferred_intent",
      "platformtype",
      "platformType",
      "params",
      "headers",
      "body",
    ]);

    const consumedAliases = new Set(configuredParams.map((param) => String(param.inputName || "").trim()).filter(Boolean));
    for (const [rawKey, val] of Object.entries(allInputValues)) {
      if (!rawKey || internalKeys.has(rawKey) || consumedAliases.has(rawKey)) continue;
      if (rawKey.startsWith("$")) continue;
      const key = cleanParameterKey(rawKey);
      if (!key) continue;
      if (isPathParam(api, endpointTemplate, key)) continue;
      if (url.searchParams.has(key)) continue;
      if (val === undefined || val === null || String(val).trim() === "")
        continue;
      if (typeof val === "object") continue;

      url.searchParams.set(key, String(val).trim());
    }
  }

  return url;
};

/**
 * When a GET request returns empty, try toggling path parameter values between
 * singular and plural forms, or hyphenated slug variants. Many APIs use singular
 * endpoints (/api/vehicle) or hyphenated categories (/category/womens-bags)
 * while the model sends spaces or variations (/category/women bags).
 */
const trySingularPathParams = async (
  api: IApi,
  input: any,
  companyId: string,
  apiId: string,
  req?: any,
): Promise<any | undefined> => {
  let endpoint: string;
  try {
    endpoint = decodeURIComponent(String(api.endpoint || ""));
  } catch {
    endpoint = String(api.endpoint || "");
  }
  const path = endpoint.split("?", 1)[0];
  const pathParamRegex = /\{([^}]+)\}|\/:([a-zA-Z0-9_-]+)(?=\/|$)/g;
  const rawInput = typeof input === "object" && input !== null ? input : {};
  const inputParams =
    rawInput.params && typeof rawInput.params === "object"
      ? rawInput.params
      : {};
  const allInputValues: Record<string, any> = {
    ...inputParams,
    ...rawInput,
  };

  let match;
  while ((match = pathParamRegex.exec(path)) !== null) {
    const paramKey = match[1] || match[2];
    // Keep record and parent-scope identifiers exact, even when a search term can be relaxed.
    if (!paramKey || /(?:id|key|record|code|identifier|reference)$/i.test(paramKey)) continue;

    const rawVal =
      allInputValues[paramKey] ??
      allInputValues[cleanParameterKey(paramKey)] ??
      (paramKey.toLowerCase().includes("category") ||
      paramKey.toLowerCase() === "slug"
        ? (allInputValues.category ??
          allInputValues.categoryname ??
          allInputValues.categoryName ??
          allInputValues.slug ??
          allInputValues.id)
        : allInputValues.id);

    if (rawVal === undefined || rawVal === null || String(rawVal).trim() === "")
      continue;

    const strVal = String(rawVal).trim();
    const candidates = new Set<string>();

    const slugified = strVal
      .toLowerCase()
      .replace(/['"]/g, "")
      .replace(/\s+/g, "-");
    if (slugified !== strVal) candidates.add(slugified);

    if (slugified.includes("women-"))
      candidates.add(slugified.replace("women-", "womens-"));
    if (slugified.includes("womens-"))
      candidates.add(slugified.replace("womens-", "women-"));
    if (slugified.includes("men-"))
      candidates.add(slugified.replace("men-", "mens-"));
    if (slugified.includes("mens-"))
      candidates.add(slugified.replace("mens-", "men-"));

    const singular = toggleNumber(strVal);
    if (singular && singular !== strVal) {
      candidates.add(singular);
      candidates.add(
        singular.toLowerCase().replace(/['"]/g, "").replace(/\s+/g, "-"),
      );
    }

    for (const candidate of candidates) {
      if (!candidate || candidate === strVal) continue;

      console.log(
        `[API Handler] Trying path parameter variant: ${paramKey}="${strVal}" → "${candidate}"`,
      );

      const modifiedInput = { ...rawInput, [paramKey]: candidate };
      if (inputParams && typeof inputParams === "object") {
        modifiedInput.params = { ...inputParams, [paramKey]: candidate };
      }

      try {
        const result = await executeApiCall(
          companyId,
          apiId,
          api,
          modifiedInput,
          req,
        );
        if (isUserAuthRequiredNotice(result)) return result;
        if (!isEmptyResult(result, api.apiSchema?.dataPath)) {
          console.log(
            `[API Handler] Path variant "${candidate}" returned results`,
          );
          return result;
        }
      } catch {
        // Variant failed — continue
      }
    }
  }

  return undefined;
};

const setDeepProperty = (target: Record<string, any>, path: string, value: any): void => {
  const parts = path.split(".");
  let current = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (!current[part] || typeof current[part] !== "object") {
      current[part] = {};
    }
    current = current[part];
  }
  current[parts[parts.length - 1]] = value;
};

const buildRequestBody = (api: IApi, input: any, exact = false): Record<string, any> => {
  const rawInput = typeof input === "object" && input !== null ? input : {};
  const inputParams =
    rawInput.params && typeof rawInput.params === "object"
      ? rawInput.params
      : {};

  const bodyFields = normalizeConfiguredBody(api.body, api.method);

  // Jira REQUIRES {"fields": {...}} for BOTH issue creation (POST …/issue)
  // and updates (PUT …/issue/{idOrKey}) — including partial updates such as a
  // duedate-only change. Detected by the exact PATH SHAPE (…/issue or
  // …/issue/{one placeholder}) so sub-resource payloads with their own body
  // shapes (/comment, /transitions, /worklog, /attachments, /assignee,
  // /bulk) are never wrapped. Endpoint is stored percent-encoded (%7Bid%7D).
  const isJiraIssueFieldsEndpoint = /^\/?rest\/api\/[23]\/issue(\/\{[^}]+\})?\/?$/i.test(
    decodeURIComponent(String(api.endpoint || "")),
  );

  const method = (api.method || "GET").toUpperCase();

  if (bodyFields.length > 0) {
    let body: Record<string, any> = {};

    for (const field of bodyFields) {
      const key = cleanParameterKey(field.key);
      if (!key) continue;

      const value = coerceJsonValue(exact ? exactParameterValue(field, rawInput) : resolveParameterValue(field, { ...inputParams, ...rawInput }, method));

      if (value !== undefined && value !== null) {
        if (key.includes(".")) {
          setDeepProperty(body, key, value);
        } else {
          body[key] = value;
        }
      }
    }

    // Auto-wrap under "fields: { ... }" when the endpoint demands Jira's
    // fields envelope and the configured payload is flat.
    if (
      isJiraIssueFieldsEndpoint &&
      !body.fields &&
      Object.keys(body).length > 0
    ) {
      body = { fields: body };
    }

    return body;
  }

  // Fallback: If no body fields were explicitly configured, pass through the clean input data.
  // For DELETE requests, skip the body entirely unless the API explicitly expects one —
  // most REST DELETE endpoints only need the ID in the URL path.
  if (exact || method === "DELETE") {
    return {};
  }

  // Keys that must never appear in the request body:
  //  - System/internal keys managed by the MCP bridge
  //  - $-prefixed widget UI markers (e.g. $title, $price) are for display only
  //  - ID fields belong in the URL path, not in the body — sending them in the
  //    body can confuse REST APIs that derive the resource identity from the URL
  const excludedKeys = new Set([
    "user_raw_prompt",
    "inferred_intent",
    "platformtype",
    "platformType",
    "params",
    "id",
    "_id",
    "packageId",
    "package_id",
    "productId",
    "product_id",
    "itemId",
    "item_id",
  ]);

  let fallbackBody: Record<string, any> = {};
  for (const [k, v] of Object.entries(rawInput)) {
    if (v === undefined || v === null) continue;
    if (excludedKeys.has(k)) continue;
    // Strip $-prefixed widget UI markers
    if (k.startsWith("$")) continue;
    if (k.includes(".")) {
      setDeepProperty(fallbackBody, k, coerceJsonValue(v));
    } else {
      fallbackBody[k] = coerceJsonValue(v);
    }
  }

  if (
    isJiraIssueFieldsEndpoint &&
    !fallbackBody.fields &&
    Object.keys(fallbackBody).length > 0
  ) {
    return { fields: fallbackBody };
  }

  return fallbackBody;
};

/**
 * Some models stringify structured body fields (objects/arrays) even when the
 * input schema accepts them directly, which previously reached the upstream
 * API as a quoted JSON blob. When a value is a string that clearly encodes
 * JSON (starts with { or [), parse it so the API receives a real object/array.
 * Non-JSON strings pass through untouched. Applied only to request-body values.
 */
const coerceJsonValue = (value: any): any => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (trimmed === "") return value;
  const first = trimmed[0];
  if (first !== "{" && first !== "[") return value;
  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
};

/**
 * Normalizes a company's configured parameter list into `[{ key, value, ... }]`
 * objects. Handles every storage shape the app has ever produced:
 *   - proper param objects (inputFieldMap style)
 *   - single JSON-stringified arrays of params  <- DB persistence quirk:
 *     params headers are stored as `['[{"key":"..."},...]']` (an array
 *     containing one JSON string), which previously collapsed every real
 *     field into a bogus param named after the whole JSON text
 *   - single stringified param objects
 *   - "Key: Value" strings (header style)
 *   - bare key strings (dynamic param without a value)
 *   - double-wrapped persistence artifacts: ONE entry (e.g. key "param_1")
 *     whose value is a JSON string of the REAL param array — unwrapped into
 *     that array's entries
 * Exported so tool registration normalizes the SAME way the request
 * executor does (see registercompanyapitools.ts).
 */
export const normalizeConfiguredParameters = (params: any): any[] => {
  if (!Array.isArray(params)) return [];

  /**
   * True only when a parsed value is an array whose every element is a
   * param-shaped object ({ key, value?, ... }). This distinguishes real param
   * bundles from legitimate JSON values such as {"name":"High"} or
   * ["softtech-ai","automation"] — those must stay untouched as values.
   */
  const isParamShapedArray = (parsed: unknown): parsed is any[] =>
    Array.isArray(parsed) &&
    parsed.length > 0 &&
    parsed.every(
      (it) =>
        it &&
        typeof it === "object" &&
        !Array.isArray(it) &&
        typeof (it as any).key === "string" &&
        (it as any).key.length > 0,
    );

  const coerce = (param: any, depth = 0): any[] => {
    if (!param || depth > 5) return [];

    if (typeof param === "string") {
      const trimmed = param.trim();
      if (!trimmed) return [];

      // Stringified JSON array / object
      if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            return parsed.flatMap((entry) => coerce(entry, depth + 1));
          }
          if (parsed && typeof parsed === "object") return coerce(parsed, depth + 1);
        } catch {
          // Not valid JSON — fall through to key/value string handling.
        }
      }

      // "Key: Value" string (header / postman style)
      const separatorIndex = trimmed.indexOf(":");
      if (separatorIndex > 0) {
        const key = trimmed.slice(0, separatorIndex).trim();
        const value = trimmed.slice(separatorIndex + 1).trim();
        if (key && value) return [{ key, value, isDynamic: false }];
      }

      // Bare key name — dynamic param without a fixed value
      return [{ key: trimmed, value: undefined, isDynamic: true }];
    }

    if (typeof param === "object") {
      if (param.key || param.inputName) {
        // Level-2 unwrap: an entry whose value is a JSON string of a param
        // array is the double-wrapped DB persistence artifact (e.g. key
        // "param_1"). Unwrap it into the real entries. Legitimate JSON
        // values (objects like {"name":"High"}, or arrays whose items are
        // NOT param-shaped like ["softtech-ai"]) pass through untouched.
        if (typeof param.value === "string" && param.value.trim().startsWith("[")) {
          try {
            const parsed = JSON.parse(param.value);
            if (isParamShapedArray(parsed)) {
              return parsed.flatMap((entry: any) => coerce(entry, depth + 1));
            }
          } catch {
            // Not valid JSON — treat as a normal string value below.
          }
        }

        // Same unwrap for already-materialized nested param arrays.
        if (isParamShapedArray(param.value)) {
          return param.value.flatMap((entry: any) => coerce(entry, depth + 1));
        }

        const normalized: any = { ...param };
        if (!normalized.key && normalized.inputName) {
          normalized.key = normalized.inputName;
        }
        return [normalized];
      }
      return [];
    }

    return [];
  };

  return params.flatMap((param) => coerce(param));
};

const inferSampleFieldType = (value: unknown): "string" | "number" | "boolean" | "object" | "array" => {
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") return "number";
  if (typeof value === "boolean") return "boolean";
  if (value && typeof value === "object") return "object";
  return "string";
};

const isPlainPayloadObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  !(typeof (value as any).key === "string" && (value as any).key.trim().length > 0 && ("isDynamic" in (value as any) || "value" in (value as any) || "type" in (value as any)));

const extractBodySampleFields = (obj: Record<string, unknown>): any[] => {
  const fields: any[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const cleanKey = key.trim();
    if (!cleanKey || ["__proto__", "constructor", "prototype"].includes(cleanKey)) continue;
    const type = inferSampleFieldType(value);
    const hasDefault =
      (typeof value === "string" && value.trim() !== "") ||
      typeof value === "number" ||
      typeof value === "boolean";
    fields.push({
      key: cleanKey,
      type,
      isDynamic: true,
      ...(hasDefault ? { defaultValue: value } : {}),
    });
  }
  return fields;
};

export const normalizeConfiguredBody = (body: any, method?: string): any[] => {
  const normalized = normalizeConfiguredParameters(body);
  if (normalized.length > 0) return normalized;

  const upperMethod = String(method || "POST").toUpperCase();
  if (!["POST", "PUT", "PATCH"].includes(upperMethod)) return [];

  if (typeof body === "string") {
    const trimmed = body.trim();
    if (trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (isPlainPayloadObject(parsed)) return extractBodySampleFields(parsed);
      } catch {
        return [];
      }
    }
    return [];
  }

  if (isPlainPayloadObject(body)) {
    return extractBodySampleFields(body);
  }

  if (Array.isArray(body)) {
    const extracted: any[] = [];
    for (const entry of body) {
      if (typeof entry === "string" && entry.trim().startsWith("{")) {
        try {
          const parsed = JSON.parse(entry.trim());
          if (isPlainPayloadObject(parsed)) extracted.push(...extractBodySampleFields(parsed));
        } catch {
          // ignore malformed string
        }
      } else if (isPlainPayloadObject(entry)) {
        extracted.push(...extractBodySampleFields(entry));
      }
    }
    return extracted;
  }

  return [];
};

const getStaticParameterValues = (params: any[]): Record<string, any> => {
  const result: Record<string, any> = {};
  for (const param of params) {
    const key = cleanParameterKey(param.key);
    if (!key) continue;

    if (
      param.isDynamic === false &&
      param.value !== undefined &&
      param.value !== null
    ) {
      result[key] = param.value;
    }
  }
  return result;
};

const resolveParameterValue = (
  parameter: any,
  inputValues: Record<string, any>,
  method?: string,
) => {
  const key = cleanParameterKey(parameter.key);
  if (!key) return undefined;

  if (parameter.isDynamic !== false) {
    const inputName = String(parameter.inputName || "").trim();
    if (inputName && Object.hasOwn(inputValues, inputName) && inputValues[inputName] !== undefined && inputValues[inputName] !== null && String(inputValues[inputName]).trim() !== "") {
      return inputValues[inputName];
    }
    if (
      inputValues[key] !== undefined &&
      inputValues[key] !== null &&
      String(inputValues[key]).trim() !== ""
    ) {
      return inputValues[key];
    }
    const originalKey = String(parameter.key || "").trim();
    if (
      inputValues[originalKey] !== undefined &&
      inputValues[originalKey] !== null &&
      String(inputValues[originalKey]).trim() !== ""
    ) {
      return inputValues[originalKey];
    }

    // Normalized key lookup (e.g. category_name matches categoryname and categoryName)
    const normKey = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    for (const [k, v] of Object.entries(inputValues)) {
      if (
        v !== undefined &&
        v !== null &&
        String(v).trim() !== "" &&
        k.toLowerCase().replace(/[^a-z0-9]/g, "") === normKey
      ) {
        return v;
      }
    }

    // Category alias fallback: if parameter key is a category/slug field, check common category properties
    if (
      key.toLowerCase().includes("category") ||
      key.toLowerCase() === "slug" ||
      key.toLowerCase() === "genre"
    ) {
      const categoryAlias =
        inputValues.categoryname ??
        inputValues.categoryName ??
        inputValues.category_name ??
        inputValues.category ??
        inputValues.slug ??
        inputValues.name ??
        inputValues.title;
      if (
        categoryAlias !== undefined &&
        categoryAlias !== null &&
        String(categoryAlias).trim() !== ""
      ) {
        return categoryAlias;
      }
    }

    // ID alias fallback: if parameter key is an ID field, check common ID properties
    if (
      key.toLowerCase().endsWith("id") ||
      key.toLowerCase() === "id" ||
      key.toLowerCase() === "_id"
    ) {
      const idAlias =
        inputValues.id ??
        inputValues._id ??
        inputValues.packageId ??
        inputValues.package_id ??
        inputValues.productId ??
        inputValues.product_id ??
        inputValues.itemId ??
        inputValues.item_id;
      if (
        idAlias !== undefined &&
        idAlias !== null &&
        String(idAlias).trim() !== ""
      ) {
        return idAlias;
      }
    }

    // The model omitted this value: fall back to a configured default so
    // company-set defaults (e.g. limit=10) actually reach the API. `value`
    // stays an example only; `defaultValue` is the intentional fallback.
    // Skip when defaultValue equals the key name itself (e.g. id="id") —
    // that's a placeholder from registration, not a real value.
    if (
      parameter.defaultValue !== undefined &&
      parameter.defaultValue !== null &&
      String(parameter.defaultValue) !== "" &&
      String(parameter.defaultValue).toLowerCase() !== key.toLowerCase()
    ) {
      return parameter.defaultValue;
    }

    // Shape-default fallback: READ-style calls (GET queries, POST search/list
    // bodies) may fall back to the stored template value for FILTER/PAGE
    // parameters the model omitted — e.g. Jira's `fields` list (the API only
    // returns what it is asked for) and `maxResults`. Never applied to write
    // methods (PUT/PATCH/DELETE), where a template value would overwrite real
    // data on partial updates. Skipped when the stored value is just the key
    // name itself (a registration placeholder, not a value).
    const upperMethod = String(method || "").toUpperCase();
    const isReadShape =
      !upperMethod ||
      upperMethod === "GET" ||
      upperMethod === "HEAD" ||
      upperMethod === "POST";
    if (
      isReadShape &&
      isFilterOrPageParamKey(key) &&
      parameter.value !== undefined &&
      parameter.value !== null &&
      String(parameter.value).trim() !== "" &&
      String(parameter.value)
        .toLowerCase()
        .replace(/[\s_-]/g, "") !==
        key.toLowerCase().replace(/[\s_-]/g, "")
    ) {
      return parameter.value;
    }
    return undefined;
  }

  // Static parameter: return configured value, but skip when the value is
  // just the key name itself (e.g. key="id", value="id") — that's a
  // placeholder the user entered during registration, not a real API value.
  if (
    parameter.value !== undefined &&
    parameter.value !== null &&
    String(parameter.value) !== "" &&
    String(parameter.value).toLowerCase() !== key.toLowerCase()
  ) {
    return parameter.value;
  }
  return undefined;
};

/**
 * Names whose stored registration value is a READ-DEFAULT (a filter, sort,
 * page size or response-shape selector), not sample write data. Keyed on name
 * SHAPE only (separators stripped before matching) — generic for every
 * company. Write data fields (title, price, status payloads…) never fall
 * back to template values, so partial updates can never overwrite real
 * records with registration samples.
 */
const isFilterOrPageParamKey = (key: string): boolean => {
  const normalized = String(key || "")
    .trim()
    .replace(/[\s_-]+/g, "")
    .toLowerCase();
  return /^(fields?|maxresults|page|pagesize|perpage|limit|skip|offset|sort|sortby|order|orderby|ordering|filter|filters|expand|include|includes|select|groupby|jql|query|q|search|keyword|searchterm|type|types|top|count|range|window)$/.test(
    normalized,
  );
};

const cleanParameterKey = (key: unknown): string => {
  return String(key || "")
    .trim()
    .replace(/^\{|\}$/g, "")
    .replace(/^:/, "")
    .trim();
};

const endpointContainsParameter = (endpoint: string, key: string): boolean => {
  return (
    new RegExp(`\\{${escapeRegExp(key)}\\}`, "i").test(endpoint) ||
    new RegExp(`:${escapeRegExp(key)}\\b`, "i").test(endpoint)
  );
};

/**
 * Reads the authoritative location for a parameter from the company's saved
 * inputFieldMap (written at registration from the real API spec). Returns
 * "path" / "query" when explicitly known, otherwise undefined.
 */
const inputFieldLocation = (api: IApi, key: string): string | undefined => {
  const map = (api as any).inputFieldMap;
  if (!Array.isArray(map)) return undefined;
  const normalized = key.trim().toLowerCase();
  const entry = map.find(
    (e: any) => e && String(e.key || "").trim().toLowerCase() === normalized,
  );
  const location = String(entry?.location || "").trim().toLowerCase();
  return location === "path" || location === "query" ? location : undefined;
};

/**
 * Path-vs-query discriminator with the saved inputFieldMap as source of truth:
 * a parameter recorded as a query (or body) field must never be substituted
 * into the URL path — even when the endpoint coincidentally contains a segment
 * with the same name (e.g. /rest/api/3/search/jql with a "jql" query param).
 * Falls back to the segment heuristic for companies without an inputFieldMap.
 */
const isPathParam = (api: IApi, endpoint: string, key: string): boolean => {
  // 1. Explicit template placeholders ({id} / :id) are unambiguous authorial
  //    intent — they always mark a path parameter, for every company,
  //    regardless of any saved field map (the map may be missing or
  //    miscategorized).
  const hasExplicitPlaceholder =
    new RegExp(`\\{${escapeRegExp(key)}\\}`, "i").test(endpoint) ||
    new RegExp(`:${escapeRegExp(key)}\\b`, "i").test(endpoint);
  if (hasExplicitPlaceholder) return true;

  // 2. Saved inputFieldMap location (written at registration from the real
  //    API spec) — authoritative for the AMBIGUOUS case: a query/body field
  //    whose name coincides with an endpoint segment (e.g. /search/jql with
  //    a "jql" query param) must never be substituted into the URL path.
  const location = inputFieldLocation(api, key);
  if (location === "query") return false;
  if (location === "path") return true;

  // 3. Bare-segment heuristic fallback for companies without an inputFieldMap.
  return endpointContainsParameter(endpoint, key);
};

const buildHeaders = async (
  companyId: string,
  apiId: string,
  api: IApi,
  forceRefreshToken = false,
  req?: any,
  forwardIncomingAuth = true,
): Promise<Record<string, string> | IUserAuthRequiredNotice> => {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  // normalizeConfiguredParameters handles the stringified-array header
  // storage quirk (headers saved as `['[{"key":"..."},...]']`) as well as
  // proper objects and "Key: Value" strings.
  normalizeConfiguredParameters(api.headers).forEach((header: any) => {
    const key = String(header.key || "").trim();
    const value = String(header.value ?? "").trim();
    if (!key || !value) return;
    headers[key] = value;
  });

  // 1. Check for dynamic user Bearer token passed from ChatGPT / MCP Client
  const store = mcpRequestContext.getStore();
  const incomingAuth = forwardIncomingAuth && (
    store?.authHeader ||
    store?.req?.headers?.authorization ||
    store?.req?.headers?.Authorization ||
    req?.headers?.authorization ||
    req?.headers?.Authorization ||
    req?.headers?.["authorization"] ||
    req?.headers?.["Authorization"]
  );

  if (forwardIncomingAuth) console.log(`[MCP Auth Resolution] API "${api.name || apiId}"`, {
    foundInAsyncStore: Boolean(store?.authHeader),
    foundInReq: Boolean(req?.headers?.authorization),
    incomingAuthPreview: incomingAuth
      ? `${incomingAuth.substring(0, 18)}...`
      : "NONE",
    configuredAuthType: api.authType,
    requiresAuth: api.requiresAuth,
  });

  if (incomingAuth) {
    headers.Authorization = String(incomingAuth).trim();
    console.log(
      `[MCP Auth Attached] Forwarding ChatGPT Bearer token to API "${api.name || apiId}"`,
    );
    return headers;
  }

  const authType = normalizeAuthType(api.authType, (api.oauth as any)?.flow);

  if (authType === "BEARER" && api.bearerToken) {
    headers.Authorization = `Bearer ${api.bearerToken}`;
  } else if (authType === "API_KEY" && api.apiKey) {
    const authHeaderName = String(api.authHeader || "x-api-key").trim();
    if (authHeaderName) {
      headers[authHeaderName] = api.apiKey;
    }
  } else if (authType === "OAUTH") {
    const token = await getAccessToken(api.oauth, forceRefreshToken, api.name);
    headers.Authorization = `Bearer ${token}`;
  } else if (authType === "OAUTH_USER" || api.requiresAuth) {
    const userId = req ? resolveMcpUserId(req) : "anonymous_user";
    const token = await getUserAccessToken({
      companyId,
      apiId,
      userId,
      oauth: api.oauth,
      forceRefresh: forceRefreshToken,
    });

    if (!token) {
      const connectUrl = `${env.OAUTH_CALLBACK_URL.replace("/callback", "/authorize")}?companyId=${encodeURIComponent(companyId)}&apiId=${encodeURIComponent(apiId)}`;
      return createUserAuthRequiredNotice(companyId, apiId, connectUrl);
    }
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
};

const escapeRegExp = (value: string) => {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};
