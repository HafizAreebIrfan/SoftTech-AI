import type { CompanySnapshot } from "./companySnapshot";
import type { ApiConnection } from "../../interfaces/auth/signup.interface";
import { parseApiFields, type ApiFieldRow } from "../../utils/mcp/apiFieldRows";
import { addMultipartPathFields, assertMultipartMethod, isMultipartFramingHeader, normalizeMultipartRows } from "../../utils/importers/multipartImportFields";

export interface CompanyApiImportPreview {
  apis: Record<string, unknown>[];
  skipped: number;
  warnings: string[];
}

const normalizedAuth = (value: string) => value.toLowerCase().replace(/[\s_-]/g, "");
const placeholder = (value: string) => /\{\{[^}]+\}\}|\$\{[^}]+\}/.test(value);
const supportedAuth = new Set(["noauth", "none", "apikey", "bearer", "bearertoken", "basic", "basicauth", "oauth", "oauth2", "oauth20", "oauth2.0", "oauthuser", "useroauth"]);
const fieldType = (value: unknown) => Array.isArray(value) ? "array" : value && typeof value === "object" ? "object" : typeof value === "number" ? "number" : typeof value === "boolean" ? "boolean" : "string";
const pathIdentity = (api: { method?: unknown; baseUrl?: unknown; endpoint?: unknown }) => {
  try {
    const url = new URL(`${String(api.baseUrl || "").replace(/\/$/, "")}${String(api.endpoint || "")}`);
    return `${String(api.method || "GET").toUpperCase()}:${url.origin}${decodeURIComponent(url.pathname).replace(/\/$/, "")}`;
  } catch { return undefined; }
};

function importFields(value: unknown, group: "params" | "headers" | "body"): ApiFieldRow[] {
  if (value === undefined || value === null || value === "") return [];
  const parsed = typeof value === "string" ? JSON.parse(group === "body" ? value.replace(/(:\s*)\{\{([^{}]+)\}\}(?=\s*[,}\]])/g, '$1"{{$2}}"') : value) : value;
  const rows = group === "body" && parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? Object.entries(parsed).map(([key, value]) => ({ key, value, isDynamic: true, type: fieldType(value) }))
    : parseApiFields(parsed, group !== "headers");
  return rows.filter((row) => row.key.trim()).map((row) => {
    const key = row.key.trim();
    if (key.split(".").some((part) => ["__proto__", "constructor", "prototype"].includes(part))) throw new Error("The imported fields contain an unsafe property name.");
    const unresolved = typeof row.value === "string" && placeholder(row.value);
    const isDynamic = group === "headers" ? false : row.isDynamic !== false;
    const { value, ...metadata } = row;
    return {
      ...metadata, key, isDynamic,
      type: row.type || (group === "body" ? fieldType(value) : "string"),
      ...(!unresolved && value !== undefined ? { value } : {}),
    };
  }).filter((row) => group !== "headers" || row.value !== undefined);
}

export function prepareCompanyApiImport(company: CompanySnapshot, selected: ApiConnection[]): CompanyApiImportPreview {
  if (!Array.isArray(selected) || selected.length === 0 || selected.length > 200) throw new Error("Select between 1 and 200 API endpoints.");
  const identities = new Set(company.apis.map(pathIdentity).filter(Boolean));
  const apis: Record<string, unknown>[] = [];
  const warnings = new Set<string>();
  let skipped = 0;
  for (const api of selected) {
    if (!api || typeof api.apiName !== "string" || !api.apiName.trim() || typeof api.apiEndpoint !== "string") throw new Error("An imported API is missing its name or endpoint.");
    let endpoint: URL;
    try { endpoint = new URL(api.apiEndpoint); } catch { throw new Error("Use complete HTTP(S) endpoint URLs in the specification before importing."); }
    if (!["http:", "https:"].includes(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.hash || placeholder(endpoint.origin)) throw new Error("Imported endpoint URLs must use HTTP(S), without credentials, fragments or unresolved host variables.");
    const method = String(api.apiMethod || "").toUpperCase();
    if (!["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].includes(method)) throw new Error("The import contains an unsupported HTTP method.");
    const path = endpoint.pathname.replace(/%7B/gi, "{").replace(/%7D/gi, "}");
    if (placeholder(path)) throw new Error("Replace unresolved URL variables or use {id} path parameters before importing.");
    const identity = pathIdentity({ method, baseUrl: endpoint.origin, endpoint: path });
    if (identities.has(identity)) { skipped++; continue; }
    const bodyMode = api.bodyMode ?? "json";
    if (bodyMode !== "json" && bodyMode !== "multipart") throw new Error("Use JSON or multipart for the imported body mode.");
    const multipart = bodyMode === "multipart";
    if (multipart) assertMultipartMethod(method);
    let params = importFields(api.apiQueryParams, "params");
    const headers = importFields(api.apiHeaders, "headers").filter((row) => !multipart || !isMultipartFramingHeader(row.key));
    const body = multipart
      ? normalizeMultipartRows(api.apiRequestBody, (message) => warnings.add(message))
      : importFields(api.apiRequestBody, "body");
    for (const [key, value] of endpoint.searchParams) {
      if (!params.some((row) => row.key === key && (!multipart || row.location !== "path"))) {
        params.push({ key, ...(value && !placeholder(value) ? { value } : {}), isDynamic: true, type: "string" });
      }
    }
    if (multipart) {
      params = addMultipartPathFields(path, params);
    } else {
      const configuredKeys = new Set(params.map((field) => field.key.toLowerCase()));
      for (const match of path.matchAll(/\{([a-zA-Z0-9_-]+)\}|(?:^|\/)\:([a-zA-Z0-9_-]+)/g)) {
        const key = match[1] || match[2];
        if (!configuredKeys.has(key.toLowerCase())) { params.push({ key, isDynamic: true, type: "string", required: true, location: "path" }); configuredKeys.add(key.toLowerCase()); }
      }
    }
    const auth = normalizedAuth(api.apiAuthType || "No Auth");
    if (!supportedAuth.has(auth)) throw new Error("The import contains an unsupported authentication type.");
    const credential = typeof api.apiCredentials === "string" && !placeholder(api.apiCredentials) ? api.apiCredentials : "";
    const changes: Record<string, unknown> = {
      name: api.apiName.trim(), method, baseUrl: endpoint.origin, endpoint: path,
      authType: api.apiAuthType || "No Auth",
      params, headers, bodyMode, body,
      requiresAuth: Boolean(api.isUserOAuth || ["oauthuser", "useroauth"].includes(auth)),
      audience: api.audience === "admin" ? "admin" : "customer",
      platformType: api.platformType || "web",
      isWidgetEnabled: false, isMapViewEnabled: false,
      ...(api.mcpDescription ? { mcpDescription: api.mcpDescription } : {}),
      ...(api.isRealtimeApi ? { isRealtimeApi: true, ...(api.streamUrl ? { streamUrl: api.streamUrl } : {}) } : {}),
      ...(api.isCheckoutApi ? { isCheckout: true, ...(api.webCheckoutUrl ? { webCheckoutUrl: api.webCheckoutUrl } : {}), ...(api.mobileDeepLink ? { mobileDeepLinkUrl: api.mobileDeepLink } : {}) } : {}),
    };
    if (api.apiAuthHeader) changes.authHeader = api.apiAuthHeader;
    if (auth === "apikey" && credential) changes.apiKey = credential;
    if (["bearer", "bearertoken"].includes(auth) && credential) changes.bearerToken = credential;
    if (["basic", "basicauth"].includes(auth)) {
      const hasBasicParts = typeof api.basicUsername === "string" && typeof api.basicPassword === "string" && api.basicUsername && api.basicPassword && !placeholder(api.basicUsername) && !placeholder(api.basicPassword);
      const raw = hasBasicParts ? `${api.basicUsername}:${api.basicPassword}` : credential;
      if (raw && !headers.some((row) => /^authorization$/i.test(row.key))) {
        const value = /^Basic\s+/i.test(raw) ? raw : `Basic ${btoa(raw)}`;
        headers.push({ key: "Authorization", value, isDynamic: false, type: "string" });
      }
    }
    if (api.isUserOAuth || auth.startsWith("oauth") || ["useroauth", "oauthuser"].includes(auth)) {
      changes.oauth = {
        authorizationUrl: api.oauthAuthorizationUrl && !placeholder(api.oauthAuthorizationUrl) ? api.oauthAuthorizationUrl : "",
        tokenUrl: api.oauthTokenUrl && !placeholder(api.oauthTokenUrl) ? api.oauthTokenUrl : "",
        clientId: api.oauthClientId && !placeholder(api.oauthClientId) ? api.oauthClientId : "",
        flow: api.isUserOAuth || ["useroauth", "oauthuser"].includes(auth) ? "authorization_code" : "client_credentials",
      };
      warnings.add("Complete each imported OAuth configuration before enabling its tools.");
    }
    if (!["noauth", "none"].includes(auth) && !credential && !headers.some((row) => /authorization|api[-_]?key/i.test(row.key) && Boolean(row.value))) warnings.add("Some imported APIs still need credentials. Existing API credentials are never copied to new endpoints.");
    if (multipart || api.sampleResponse || api.isTested || api.isAnalyzed) warnings.add("Imported examples are not live verification. Test or analyze each API after importing.");
    identities.add(identity);
    apis.push(changes);
  }
  if (!apis.length) throw new Error("All selected endpoints already exist in this workspace.");
  if (company.apis.length + apis.length > 200) throw new Error("This import exceeds the workspace's 200 API limit. Select fewer endpoints.");
  return { apis, skipped, warnings: [...warnings] };
}
