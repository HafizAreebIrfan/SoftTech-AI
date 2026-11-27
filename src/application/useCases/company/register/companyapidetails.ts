import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { ICompanyRepository } from "../../../ports/companies/register/companyregisterrepository";
import { ICompany } from "../../../../domain/types/company.types";
import { resolveApiUiPreferences } from "../../../../domain/utils/apiUiPreferences";
import {
  decodeRelativeMultipartEndpoint,
  isMultipartFileType,
  MultipartApiConfigError,
  multipartApiOrigin,
  validateApiFileLocations,
  validateMultipartApiConfig,
} from "../../../../domain/utils/multipartApiConfig";
import {
  generateMcpDescription,
  isStaleOrInvalidDescription,
} from "../../../../infrastructure/mcp/tools/RegisterCompanyTools/mcpDescriptionGenerator";

const toToolName = (name: string, index: number): string => {
  const normalized = (name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return normalized ? `call_${normalized}` : `call_api_${index + 1}`;
};

const parseRows = (rows: any, legacy: any, query: boolean): any[] => {
  // Old records often have an empty schema-default array alongside real
  // serialized rows. Explicit patch arrays are handled before this fallback.
  if (Array.isArray(rows) && (rows.length || !legacy)) return rows;
  if (typeof legacy === "string") {
    try { legacy = JSON.parse(legacy); } catch { return []; }
  }
  if (Array.isArray(legacy)) return legacy;
  return legacy && typeof legacy === "object"
    ? Object.entries(legacy).map(([key, value]) => ({ key, value, ...(query ? { isDynamic: true } : {}) }))
    : [];
};
const parseParams = (api: any) => parseRows(api.params, api.apiQueryParams, true);
const parseHeaders = (api: any) => parseRows(api.headers, api.apiHeaders, false);
const methodOf = (api: any) => String(api.method ?? api.apiMethod ?? "GET").trim().toUpperCase();
const endpointOf = (api: any) => api.endpoint ?? api.apiEndpoint ?? "";
const comparableEndpoint = (api: any) => String(endpointOf(api)).replace(/%7B/gi, "{").replace(/%7D/gi, "}");
const modeOf = (api: any) => api?.bodyMode === undefined ? "json" : api.bodyMode;
const isUploadApi = (api: { bodyMode?: unknown }) => api.bodyMode === "multipart";
const involvesMultipart = (previous: any, next: any) => isUploadApi(previous || {}) || isUploadApi(next);
const authOf = (api: any) => {
  const key = String(api.authType || api.authtype || api.apiAuthType || "NONE").toLowerCase().replace(/[^a-z0-9]/g, "");
  const aliases = new Map([["noauth", "none"], ["bearer", "bearertoken"], ["basic", "basicauth"], ["oauth2", "oauth"], ["oauth20", "oauth"], ["useroauth", "oauthuser"]]);
  return aliases.get(key) ?? key;
};
const oauthOf = (api: any) => ({
  tokenUrl: api.oauth?.tokenUrl || api.oauthTokenUrl, clientId: api.oauth?.clientId || api.oauthClientId,
  authorizationUrl: api.oauth?.authorizationUrl, flow: api.oauth?.flow, scopes: api.oauth?.scopes,
  clientSecret: api.oauth?.clientSecret || api.oauthClientSecret,
});

const requestContract = (api: any) => ({
  method: methodOf(api), endpoint: endpointOf(api), baseUrl: api.baseUrl, bodyMode: modeOf(api),
  params: parseParams(api), headers: parseHeaders(api), body: api.body ?? [],
  authType: authOf(api), requiresAuth: Boolean(api.requiresAuth), authHeader: api.authHeader || undefined,
  apiKey: api.apiKey || api.apiKeyVal, bearerToken: api.bearerToken || undefined, oauth: oauthOf(api),
  basicPassword: api.basicPassword, apiCredentials: api.apiCredentials,
});

/** Omitted body is a patch; a format switch starts a new, empty contract. */
export const savedBodyRows = (previous: any, changes: any, mergeJson: (rows: any, old: any) => any) => {
  const switched = changes.bodyMode !== undefined && changes.bodyMode !== modeOf(previous);
  if (changes.body === undefined) return switched ? [] : previous?.body;
  if ((changes.bodyMode === undefined ? modeOf(previous) : changes.bodyMode) === "multipart") {
    if (switched || !Array.isArray(previous?.body) || !Array.isArray(changes.body)) return changes.body;
    // Sanitized clients omit secret static values. Retain only an unchanged
    // text field's value by exact part key, never file metadata or a default.
    return changes.body.map((row: any) => {
      if (row?.isDynamic !== false || row.value !== undefined || typeof row.key !== "string" || isMultipartFileType(row.type)) return row;
      const prior = previous.body.find((old: any) => old?.key === row.key.trim() && old.isDynamic === false && !isMultipartFileType(old.type));
      return prior?.value !== undefined ? { ...row, value: prior.value } : row;
    });
  }
  return mergeJson(changes.body, switched ? undefined : previous?.body);
};

export const rejectMultipartOriginChange = (previous: any, next: any): void => {
  if (!previous || !involvesMultipart(previous, next)) return;
  const origin = multipartApiOrigin(previous.baseUrl);
  if (!origin || origin !== multipartApiOrigin(next.baseUrl)) {
    throw new MultipartApiConfigError("Register a new API instead of changing the origin of an API when using multipart Body.");
  }
};

// A different destination, credential header or OAuth identity must not get
// old secrets, even from arbitrary static headers or redacted field defaults.
// Keep runtime declarations; values for the new identity must be supplied anew.
export const previousRequestConfig = (previous: any, changes: any): any => {
  if (!previous || !involvesMultipart(previous, changes)) return previous;
  const target = { ...previous, ...changes, oauth: { ...previous.oauth, ...changes.oauth } };
  rejectMultipartOriginChange(previous, target);
  if (previous.bodyMode === "multipart" && target.bodyMode !== "multipart") decodeRelativeMultipartEndpoint(endpointOf(target));
  const oauth = oauthOf(previous);
  const sameOAuth = ["clientId", "authorizationUrl", "tokenUrl", "flow"].every((key) =>
    changes.oauth?.[key] === undefined || changes.oauth[key] === oauth[key]);
  if (methodOf(target) === methodOf(previous) && comparableEndpoint(target) === comparableEndpoint(previous) &&
      new URL(target.baseUrl).pathname.replace(/\/$/, "") === new URL(previous.baseUrl).pathname.replace(/\/$/, "") &&
      authOf(target) === authOf(previous) && String(target.authHeader ?? "").toLowerCase() === String(previous.authHeader ?? "").toLowerCase() && sameOAuth &&
      (changes.oauthClientId === undefined || changes.oauthClientId === oauth.clientId) &&
      (changes.oauthTokenUrl === undefined || changes.oauthTokenUrl === oauth.tokenUrl)) return previous;

  const safe = { ...previous };
  for (const key of ["apiKey", "apiKeyVal", "authHeader", "bearerToken", "basicPassword", "apiCredentials", "oauthClientSecret", "clientSecret", "accessToken", "refreshToken", "authorization", "cookie", "password", "apiHeaders", "apiQueryParams", "requestBody", "apiRequestBody"]) delete safe[key];
  if (safe.oauth) safe.oauth = Object.fromEntries(["authorizationUrl", "tokenUrl", "clientId", "flow", "scopes"].filter((key) => safe.oauth[key] !== undefined).map((key) => [key, safe.oauth[key]]));
  safe.headers = [];
  const declarations = (rows: any[]) => rows.filter((row) => typeof row?.key === "string" && row.isDynamic !== false)
    .map((row) => Object.fromEntries(["key", "type", "isDynamic", "inputName", "required", "description", "maxFileBytes"].filter((key) => row[key] !== undefined).map((key) => [key, row[key]])));
  safe.params = declarations(parseParams(previous));
  safe.body = declarations(Array.isArray(previous.body) ? previous.body : []);
  return safe;
};

/** Validate the effective request before a write, not client-supplied maps or verification flags. */
export const applySavedBodyConfig = (api: any, previous?: any, rebuildMap = false): void => {
  if (api.bodyMode === "multipart" && (!api.baseUrl || !endpointOf(api))) {
    throw new MultipartApiConfigError("Multipart Body needs a registered base URL and relative endpoint path.");
  }
  if (involvesMultipart(previous, api)) {
    // Original payloads are checked before adapting legacy aliases. Do not let
    // a saved shadow body block a clear or survive a change of representation.
    delete api.requestBody;
    delete api.apiRequestBody;
  }
  const body = validateMultipartApiConfig(api);
  api.bodyMode = modeOf(api);
  if (body !== undefined) {
    api.body = body;
    api.method = methodOf(api);
  }
  const changed = !previous || !isDeepStrictEqual(requestContract(previous), requestContract(api));
  if (changed || rebuildMap) api.inputFieldMap = buildInputFieldMap(api);
  if (changed) {
    // Initial legacy JSON onboarding can report its own registration test.
    api.testedonregister = !previous && api.bodyMode === "json" && api.testedonregister === true;
    if ("isTested" in api) api.isTested = false;
  } else if (body !== undefined) {
    api.testedonregister = Boolean(previous.testedonregister);
    if ("isTested" in api) api.isTested = Boolean(previous.isTested);
  }
};

export const buildInputFieldMap = (api: any): any[] => {
  const map: any[] = [];
  const seenKeys = new Set<string>();

  // 1. Path parameters from endpoint (e.g. /cars/{id}, /users/:userId)
  const endpoint = String(api.endpoint || api.apiEndpoint || "");
  const pathParamMatches =
    endpoint.match(/\{([^}]+)\}|:([a-zA-Z0-9_-]+)|%7B([^%]+)%7D/gi) || [];
  for (const match of pathParamMatches) {
    const rawKey = match.replace(/[{}:]|%7B|%7D/gi, "").trim();
    if (rawKey && !seenKeys.has(rawKey.toLowerCase())) {
      seenKeys.add(rawKey.toLowerCase());
      map.push({
        key: rawKey,
        label:
          rawKey.charAt(0).toUpperCase() +
          rawKey.slice(1).replace(/([A-Z])/g, " $1").trim(),
        location: "path",
        type: "string",
        required: true,
      });
    }
  }

  // 2. Query / Configured parameters
  const params = Array.isArray(api.params) ? api.params : parseParams(api);
  for (const p of params) {
    if (!p) continue;
    const key = String(p.key || p.name || "").replace(/[{}]/g, "").trim();
    if (key && !seenKeys.has(key.toLowerCase())) {
      seenKeys.add(key.toLowerCase());
      map.push({
        key,
        label:
          p.label ||
          key.charAt(0).toUpperCase() +
            key.slice(1).replace(/([A-Z])/g, " $1").trim(),
        location: p.location || "query",
        type: p.type || "string",
        required: Boolean(p.required),
        description: p.description || "",
      });
    }
  }

  // 3. Body fields
  const body = Array.isArray(api.body) ? api.body : [];
  for (const b of body) {
    if (!b) continue;
    const key = String(b.key || b.name || "").replace(/[{}]/g, "").trim();
    const multipart = api.bodyMode === "multipart";
    if (key && (multipart || !seenKeys.has(key.toLowerCase()))) {
      seenKeys.add(key.toLowerCase());
      map.push({
        key,
        ...(multipart && b.inputName ? { inputName: b.inputName } : {}),
        ...(multipart && isMultipartFileType(b.type) ? { maxFileBytes: b.maxFileBytes } : {}),
        label:
          b.label ||
          key.charAt(0).toUpperCase() +
            key.slice(1).replace(/([A-Z])/g, " $1").trim(),
        location: "body",
        type: b.type || "string",
        required: Boolean(b.required),
        description: b.description || "",
      });
    }
  }

  // 4. Headers
  const headers = Array.isArray(api.headers) ? api.headers : parseHeaders(api);
  for (const h of headers) {
    if (!h) continue;
    const key = String(h.key || h.name || "").trim();
    if (
      key &&
      !seenKeys.has(key.toLowerCase()) &&
      !/^(authorization|content-type|accept)$/i.test(key)
    ) {
      seenKeys.add(key.toLowerCase());
      map.push({
        key,
        label: h.label || key,
        location: "header",
        type: "string",
        required: Boolean(h.required),
      });
    }
  }

  return map;
};

export const buildOutputFieldMap = (api: any): any[] => {
  const schema = api.apiSchema || api.schema;
  const fields = Array.isArray(schema?.fields) ? schema.fields : [];
  if (fields.length > 0) {
    return fields.map((f: any) => ({
      key: f.key,
      label: f.label || f.key,
      type: f.type || "text",
      path: f.path || f.key,
      uiRole: f.uiRole || null,
      primary: Boolean(f.primary),
      hidden: Boolean(f.hidden),
    }));
  }
  return [];
};

const mergeConfiguredEntries = (incoming: any[], previous: any[], header = false): any[] => {
  const fieldKey = (row: any) => {
    const key = row?.key ?? row?.name;
    return typeof key === "string" && header ? key.toLowerCase() : key;
  };
  return incoming.map((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
    const key = fieldKey(entry);
    const prior = key && previous?.find((row) => fieldKey(row) === key && !isMultipartFileType(row?.type));
    const merged = prior ? { ...prior, ...entry } : entry;
    if (entry.value === undefined && prior?.value !== undefined) merged.value = prior.value;
    return merged;
  });
};

const mergeOAuthConfig = (incoming: any, existing: any) => {
  if (!incoming) return existing;
  return {
    ...(existing || {}),
    ...incoming,
    clientSecret:
      incoming.clientSecret || existing?.clientSecret || undefined,
  };
};

const transformApiEntry = (api: any, index: number, companyName?: string): any => {
  const params = parseParams(api);
  const headers = parseHeaders(api);
  const body = Array.isArray(api.body) ? api.body : [];
  const existingSchema = api.apiSchema || api.schema || null;

  const oauth =
    api.oauth ||
    (api.oauthTokenUrl || api.oauthClientId
      ? {
          tokenUrl: api.oauthTokenUrl || "",
          clientId: api.oauthClientId || "",
          clientSecret: api.oauthClientSecret || api.apiKey || "",
        }
      : undefined);

  const inputFieldMap =
    Array.isArray(api.inputFieldMap) && api.inputFieldMap.length > 0
      ? api.inputFieldMap
      : buildInputFieldMap({ ...api, params, headers, body });

  const outputFieldMap =
    Array.isArray(api.outputFieldMap) && api.outputFieldMap.length > 0
      ? api.outputFieldMap
      : buildOutputFieldMap({ ...api, apiSchema: existingSchema });

  return {
    ...(api.id != null ? { id: api.id } : {}),
    ...(api._id != null ? { _id: api._id } : {}),
    name: api.name || api.apiName || "",
    method: api.method || api.apiMethod || "GET",
    baseUrl: api.baseUrl || "",
    endpoint: api.endpoint || api.apiEndpoint || "",
    authType: api.authType || api.authtype || api.apiAuthType || "NONE",
    authHeader: api.authHeader || undefined,
    params,
    headers,
    bodyMode: modeOf(api),
    body,
    apiKey: api.apiKey || api.apiKeyVal || undefined,
    bearerToken: api.bearerToken || undefined,
    oauth,
    oauthClientSecret: api.oauthClientSecret || undefined,
    platformType: api.platformType || "web",
    audience: api.audience || "",
    isCheckout: Boolean(api.isCheckout),
    webCheckoutUrl: api.webCheckoutUrl || api.checkoutTemplate || undefined,
    mobileDeepLinkUrl:
      api.mobileDeepLinkUrl || api.mobileDeepLink || undefined,
    isRealtimeApi: Boolean(api.isRealtimeApi),
    streamUrl: api.streamUrl || undefined,
    apiSchema: existingSchema,
    sampleResponse: api.sampleResponse || (api as any).sampleresponse || undefined,
    mcpToolName:
      api.mcpToolName || toToolName(api.name || api.apiName || "", index),
    mcpDescription:
      api.mcpDescription && !isStaleOrInvalidDescription(api.mcpDescription)
        ? api.mcpDescription
        : (api.apiSchema?.toolDescription && !isStaleOrInvalidDescription(api.apiSchema.toolDescription))
          ? api.apiSchema.toolDescription
          : generateMcpDescription(api, { companyName: companyName || api.companyName }),
    mcpResourceUri: api.mcpResourceUri || "ui://generic/widgets.html",
    requiresAuth: Boolean(api.requiresAuth),
    inputFieldMap,
    outputFieldMap,
    fallbackWidget: api.fallbackWidget || "",
    ...resolveApiUiPreferences(api),
    ...(api.isTested !== undefined ? { isTested: Boolean(api.isTested) } : {}),
    testedonregister: Boolean(api.testedonregister),
  };
};

const isInternalAuthRoute = (endpoint: string, name: string): boolean => {
  const lowerEndpoint = String(endpoint || "").toLowerCase();
  const lowerName = String(name || "").toLowerCase();

  return (
    /\/api\/auth\/(login|signin|register|signup|verify-mfa|verify_mfa|oauth|google|github|forgot-password|reset-password)/i.test(
      lowerEndpoint,
    ) ||
    /^(login|sign in|register|sign up|google oauth|github oauth|verify mfa)$/i.test(
      lowerName,
    )
  );
};

class ApiIdentityError extends Error {}

// An explicit identity is authoritative; an unknown ID must not fall through to
// a similar name, endpoint, or array slot and pick up somebody else's secrets.
const matchSavedApi = (apis: any[], api: any, selecting = false): any => {
  const unique = (matches: any[]) => {
    if (matches.length > 1) throw new ApiIdentityError("API identity is ambiguous. Select a unique API ID or tool name.");
    return matches[0];
  };
  const id = api.id ?? api._id;
  const byTool = api.mcpToolName && unique(apis.filter((old) => old.mcpToolName === api.mcpToolName));
  if (id != null) {
    const byId = unique(apis.filter((old) => [old.id, old._id].some((key) => key != null && String(key) === String(id))));
    if (byTool && byTool !== byId && (byId || byTool.id != null || byTool._id != null)) throw new ApiIdentityError("API ID and tool name do not identify the same API.");
    return byId || byTool;
  }
  if (api.mcpToolName) return byTool;
  const routeMatches = apis.filter((old) => endpointOf(api) && endpointOf(api) === endpointOf(old) &&
    ((selecting && api.method === undefined) || methodOf(api) === methodOf(old)));
  const sameBase = (old: any) => {
    if (old.baseUrl === api.baseUrl) return true;
    if (!multipartApiOrigin(old.baseUrl) || !multipartApiOrigin(api.baseUrl)) return false;
    return new URL(old.baseUrl).href.replace(/\/$/, "") === new URL(api.baseUrl).href.replace(/\/$/, "");
  };
  const exact = unique(routeMatches.filter((old) => sameBase(old) || (selecting && api.baseUrl === undefined)));
  if (exact) return exact;
  // Name-only matching is for legacy JSON clients. It is not proof of the
  // identity of an upload destination, even when the new origin is the same.
  const byName = unique(apis.filter((old) => api.name && (old.name || old.apiName) === api.name));
  if (byName && involvesMultipart(byName, api)) {
    if (api.baseUrl !== undefined) rejectMultipartOriginChange(byName, api);
    return selecting ? byName : undefined;
  }
  return byName || unique(routeMatches.filter((old) => !involvesMultipart(old, api) && !api.baseUrl));
};

export class ApiDetailsConflictError extends Error {
  constructor() { super("The saved API configuration changed. Refresh the workspace before saving again."); }
}

export class ApiConfigurationError extends Error {
  constructor(
    public readonly status: 409 | 422,
    public readonly issues: { apiIndex: number; message: string }[],
  ) {
    super(issues.length === 1 ? issues[0].message
      : status === 409 ? "Some API configurations could not be uniquely identified." : "Some API configurations are invalid.");
  }
}

export async function saveCompanyApiDetails(
  companyRepository: ICompanyRepository,
  companyId: string,
  payload: any,
): Promise<ICompany | null> {
  if (!companyId) throw new Error("companyId is required");
  if (
    !payload.apis ||
    !Array.isArray(payload.apis)
  ) {
    throw new Error("apis must be an array");
  }

  // Keep submitted indexes for error details even when auth-only rows are skipped.
  const indexedApis: { raw: any; apiIndex: number }[] = payload.apis.map((raw: any, apiIndex: number) => ({ raw, apiIndex }));
  const businessApis = indexedApis.filter(
    ({ raw }) => !isInternalAuthRoute(raw.endpoint || raw.apiEndpoint, raw.name || raw.apiName),
  );

  const apisToProcess = businessApis.length > 0 ? businessApis : indexedApis;

  const company = await companyRepository.findById(companyId);
  const companyName = company?.companyName;
  const existingApis = (company?.apis || []).map((api: any) => api.toObject?.() ?? api);
  const reservedTools = new Set(existingApis.map((api) => api.mcpToolName));
  const usedTools = new Set<string>();
  const claimedIds = new Map<string, number>();
  const claimedTools = new Map<string | object, number>();
  const identityIssues = new Map<number, string>();
  const validationIssues: ApiConfigurationError["issues"] = [];

  const claimIdentity = <T>(seen: Map<T, number>, identity: T, apiIndex: number) => {
    const first = seen.get(identity);
    if (first === undefined) seen.set(identity, apiIndex);
    else if (first !== apiIndex) {
      for (const index of [first, apiIndex]) {
        if (!identityIssues.has(index)) identityIssues.set(index, "More than one submitted row identifies the same API.");
      }
    }
  };

  const apis = apisToProcess.flatMap(({ raw, apiIndex }, index) => {
    const api = { ...raw };
    for (const [field, legacy] of [["method", "apiMethod"], ["name", "apiName"], ["endpoint", "apiEndpoint"], ["authType", "apiAuthType"], ["authType", "authtype"]]) {
      if (api[field] === undefined && api[legacy] !== undefined) api[field] = api[legacy];
    }
    try {
      const submittedId = api.id ?? api._id;
      if (submittedId != null) claimIdentity(claimedIds, String(submittedId), apiIndex);
      if (api.mcpToolName && reservedTools.has(api.mcpToolName)) claimIdentity(claimedTools, api.mcpToolName, apiIndex);

      const saved = matchSavedApi(existingApis, api);
      const id = String(saved?.id ?? saved?._id ?? submittedId ?? randomUUID());
      claimIdentity(claimedIds, id, apiIndex);
      if (saved) claimIdentity(claimedTools, saved.mcpToolName || saved, apiIndex);
      if (identityIssues.has(apiIndex)) return [];

      const base = saved?.mcpToolName || api.mcpToolName || toToolName(api.name, index);
      let tool = base;
      for (let suffix = 2; !saved?.mcpToolName && (usedTools.has(tool) || reservedTools.has(tool)); suffix++) tool = `${base}_${suffix}`;
      usedTools.add(tool);

      const existing = previousRequestConfig(saved, api);
      const mode = api.bodyMode === undefined ? modeOf(saved) : api.bodyMode;
      validateApiFileLocations({ ...api, bodyMode: mode });
      const rows = (field: "params" | "headers", legacy: string, parse: (source: any) => any[]) => {
        const prior = parse(existing || {});
        if (api[field] === undefined && api[legacy] === undefined) return prior;
        // Legacy JSON onboarding used [] for an untouched/redacted sidebar. Its
        // explicit clearing endpoint is dashboard management; upload edits use [].
        if (saved && !involvesMultipart(saved, api) && Array.isArray(api[field]) && !api[field].length && !api[legacy]) return prior;
        return mergeConfiguredEntries(parse(api), prior, field === "headers");
      };
      const incomingBody = savedBodyRows(existing, api, (incoming, prior) => Array.isArray(incoming) ? mergeConfiguredEntries(incoming, prior) : incoming);
      const merged = {
        ...existing,
        ...api,
        id,
        _id: saved?._id ?? api._id,
        mcpToolName: tool,
        ...resolveApiUiPreferences(api, existing),
        apiSchema: api.apiSchema || api.schema || existing?.apiSchema || null,
        params: rows("params", "apiQueryParams", parseParams),
        headers: rows("headers", "apiHeaders", parseHeaders),
        bodyMode: mode,
        body: incomingBody === undefined ? [] : incomingBody,
        apiKey: api.apiKey || api.apiKeyVal || existing?.apiKey,
        authHeader: api.authHeader || existing?.authHeader,
        bearerToken: api.bearerToken || existing?.bearerToken,
        oauth: mergeOAuthConfig(api.oauth, existing?.oauth),
        oauthClientSecret: api.oauthClientSecret || existing?.oauthClientSecret || undefined,
        inputFieldMap: api.inputFieldMap?.length ? api.inputFieldMap : existing?.inputFieldMap,
        outputFieldMap: api.outputFieldMap?.length ? api.outputFieldMap : existing?.outputFieldMap,
        fallbackWidget: api.fallbackWidget || existing?.fallbackWidget || "",
      };
      // Canonical rows now own these slots, including an explicit []. Incoming
      // legacy aliases were validated above; never keep the old serialized copy.
      delete merged.apiHeaders;
      delete merged.apiQueryParams;
      applySavedBodyConfig(merged, saved, ["bodyMode", "body", "params", "headers", "apiQueryParams", "apiHeaders", "inputFieldMap"].some((key) => api[key] !== undefined));
      return [transformApiEntry(merged, index, companyName)];
    } catch (error) {
      // Both error types use fixed validation messages, never request values.
      if (error instanceof ApiIdentityError) identityIssues.set(apiIndex, error.message);
      else if (error instanceof MultipartApiConfigError) validationIssues.push({ apiIndex, message: error.message });
      else throw error;
      return [];
    }
  });

  if (identityIssues.size > 0) {
    const issues = [...identityIssues].sort(([a], [b]) => a - b).map(([apiIndex, message]) => ({ apiIndex, message }));
    throw new ApiConfigurationError(409, issues);
  }
  if (validationIssues.length > 0) throw new ApiConfigurationError(422, validationIssues);

  const updateData: any = {
    apis,
    onboardingStep: Math.max(company?.onboardingStep || 0, 2),
    updatedAt: new Date(),
  };

  if (payload.authStrategy) {
    updateData.authStrategy = payload.authStrategy;
  }

  if (payload.googleMapsApiKey !== undefined) {
    updateData.googleMapsApiKey = payload.googleMapsApiKey;
  }

  if (company && companyRepository.updateApisIfCurrent && (apis.some(isUploadApi) || existingApis.some(isUploadApi))) {
    const { updatedAt, apis: savedApis, ...metadata } = updateData;
    const saved = await companyRepository.updateApisIfCurrent(companyId, company.updatedAt, savedApis, metadata);
    if (!saved) throw new ApiDetailsConflictError();
    return saved;
  }
  return await companyRepository.update(companyId, updateData);
}

export async function updateSingleApiUiSettings(
  companyRepository: ICompanyRepository,
  companyId: string,
  payload: {
    apiId?: string;
    apiIndex?: number;
    mcpToolName?: string;
    isWidgetEnabled?: boolean;
    isMapViewEnabled?: boolean;
    uiConfig?: any;
    mcpDescription?: string;
    sampleResponse?: string;
    apiSchema?: any;
    apiName?: string;
    apiEndpoint?: string;
    apiMethod?: string;
    name?: string;
    endpoint?: string;
    method?: string;
    baseUrl?: string;
    bodyMode?: "json" | "multipart";
    headers?: any[];
    params?: any[];
    body?: any[];
  },
): Promise<ICompany | null> {
  if (!companyId) throw new Error("companyId is required");
  const company = await companyRepository.findById(companyId);
  if (!company) throw new Error("Company not found");

  const apis = [...(company.apis || [])] as any[];
  const fields = { ...payload } as any;
  for (const [field, legacy] of [["name", "apiName"], ["method", "apiMethod"], ["endpoint", "apiEndpoint"]]) {
    if (fields[field] === undefined && fields[legacy] !== undefined) fields[field] = fields[legacy];
  }
  const selected = matchSavedApi(apis, { ...fields, id: payload.apiId }, true);
  // An explicit legacy index is not a fallback for a stale ID, tool or name.
  const indexOnly = !payload.apiId && !payload.mcpToolName && !fields.name && !fields.endpoint;
  const index = payload.apiIndex;
  const target = selected || (indexOnly && Number.isInteger(index) && index >= 0 && index < apis.length ? apis[index] : undefined);
  if (!target) throw new Error("API not found");
  const targetIndex = apis.indexOf(target);
  const existing = target.toObject?.() ?? target;
  const rowEdit = ["bodyMode", "body", "params", "headers", "apiQueryParams", "apiHeaders", "apiRequestBody", "requestBody"].some((key) => fields[key] !== undefined);
  // apiEndpoint/apiMethod are also selectors; echoing them on a display-only
  // call must not revalidate, rewrite, or invalidate the saved request.
  const destinationEdit = (fields.baseUrl !== undefined && fields.baseUrl !== existing.baseUrl) ||
    (fields.endpoint !== undefined && fields.endpoint !== endpointOf(existing)) ||
    (fields.method !== undefined && methodOf(fields) !== methodOf(existing));
  let edited = { ...existing };
  if (rowEdit || destinationEdit) {
    if (target !== selected && involvesMultipart(existing, fields)) throw new Error("Select a stable API ID or tool name before editing the upload request.");
    if (fields.baseUrl !== undefined && fields.baseUrl !== existing.baseUrl && !involvesMultipart(existing, fields)) {
      throw new Error("Use API management to change the base URL of a JSON API.");
    }
    const previous = previousRequestConfig(existing, fields);
    edited = { ...previous };
    validateApiFileLocations({ ...fields, bodyMode: fields.bodyMode === undefined ? modeOf(previous) : fields.bodyMode });
    for (const key of ["bodyMode", "baseUrl", "method", "endpoint"]) if (fields[key] !== undefined) edited[key] = fields[key];
    if (fields.method !== undefined) edited.apiMethod = fields.method;
    if (fields.endpoint !== undefined) edited.apiEndpoint = fields.endpoint;
    if (fields.headers !== undefined || fields.apiHeaders !== undefined) {
      edited.headers = mergeConfiguredEntries(parseHeaders(fields), parseHeaders(previous), true);
      delete edited.apiHeaders;
    }
    if (fields.params !== undefined || fields.apiQueryParams !== undefined) {
      edited.params = mergeConfiguredEntries(parseParams(fields), parseParams(previous));
      delete edited.apiQueryParams;
    }
    if (fields.body !== undefined || fields.bodyMode !== undefined) edited.body = savedBodyRows(previous, fields, (rows) => rows);
    applySavedBodyConfig(edited, existing, true);
  }
  Object.assign(edited, resolveApiUiPreferences(payload, existing));
  apis[targetIndex] = edited;
  if (fields.name !== undefined) edited.name = edited.apiName = fields.name;
  if (payload.mcpDescription !== undefined) edited.mcpDescription = payload.mcpDescription;
  if (payload.apiSchema) edited.apiSchema = payload.apiSchema;
  else if (payload.mcpDescription) edited.apiSchema = { ...existing.apiSchema, toolDescription: payload.mcpDescription };
  if (payload.sampleResponse !== undefined) edited.sampleResponse = payload.sampleResponse;

  if (companyRepository.updateApisIfCurrent && (isUploadApi(existing) || apis.some(isUploadApi))) {
    const saved = await companyRepository.updateApisIfCurrent(companyId, company.updatedAt, apis);
    if (!saved) throw new ApiDetailsConflictError();
    return saved;
  }
  return await companyRepository.update(companyId, {
    apis,
    updatedAt: new Date(),
  });
}
