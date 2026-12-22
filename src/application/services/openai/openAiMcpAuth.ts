import { isPublicHttpsUrl, MCP_SLUG_PATTERN, onlyOwnKeys, OpenAiExportError, safeUrl } from "./openAiPluginConfig";
import type { OpenAiCompanyProjection, OpenAiWarning } from "./openAiPluginConfig";

// Inclusion only. In particular, never project all of authStrategy, apis or apis.oauth.
export const OPENAI_AUTH_PROJECTION = Object.freeze({
  "authStrategy.strategyType": 1, "authStrategy.authorizationServer": 1,
  "authStrategy.authorizationEndpoint": 1, "authStrategy.tokenEndpoint": 1, "authStrategy.scopes": 1,
  "apis.authType": 1, "apis.authtype": 1, "apis.apiAuthType": 1, "apis.requiresAuth": 1,
  "apis.oauth.flow": 1, "apis.bodyMode": 1, "apis.method": 1,
} as const);

type RegisteredStrategy = {
  strategyType?: unknown; authorizationServer?: unknown; authorizationEndpoint?: unknown;
  tokenEndpoint?: unknown; scopes?: unknown;
};
export interface OpenAiAuthApi {
  authType?: unknown; authtype?: unknown; apiAuthType?: unknown; requiresAuth?: unknown;
  oauth?: { flow?: unknown }; bodyMode?: unknown; method?: unknown;
  // Other public fields can share this projected row; the auth resolver never uses them.
  name?: unknown; mcpToolName?: unknown;
}
export interface OpenAiAuthCompany { authStrategy?: RegisteredStrategy | null; apis?: readonly OpenAiAuthApi[] }

const AUTH_METHODS = ["none", "client_secret_basic", "client_secret_post", "private_key_jwt"] as const;
export type OpenAiOAuthClient =
  | { mode: "provided"; clientId: string; tokenEndpointAuthMethod?: typeof AUTH_METHODS[number] }
  | { mode: "dcr" | "cimd" };
const ENDPOINTS = ["authorizationUrl", "tokenUrl", "registrationUrl", "oidcConfigurationUrl", "oidcUserinfoEndpoint"] as const;
const SCOPE_LISTS = ["baseScopes", "defaultScopes", "oidcScopesSupported"] as const;
type OAuthType = "oauth" | "mixed";
type OAuthDeclaration = {
  type: OAuthType; client: OpenAiOAuthClient; resource: string; authorizationServerBase: string; oidcEnabled?: boolean;
} & Partial<Record<typeof ENDPOINTS[number], string>> & Partial<Record<typeof SCOPE_LISTS[number], string[]>>;
export type OpenAiMcpAuth = { type: "none" } | OAuthDeclaration;

const STRATEGIES = ["none", "api_key", "bearer", "oauth2", "custom_header"] as const;
export interface OpenAiAuthEvidence {
  registrationStrategy: typeof STRATEGIES[number] | "absent" | "unknown";
  hasRegisteredOAuthHints: boolean;
  apiCount: number; noAuthApis: number; serviceCredentialApis: number; protectedApis: number; ambiguousApis: number;
}
export interface OpenAiAuthStatus {
  status: "unresolved" | "deployment_configured";
  type?: OpenAiMcpAuth["type"];
  source?: "deployment_config" | "deployment_with_registered_endpoints" | "registered_no_user_auth";
  runtimeTested: false; clientMode?: OpenAiOAuthClient["mode"];
  evidence: OpenAiAuthEvidence; warnings: OpenAiWarning[];
}
export interface OpenAiAuthResolution { auth?: OpenAiMcpAuth; authStatus: OpenAiAuthStatus }

function invalid(): never {
  throw new OpenAiExportError(503, "MCP_AUTH_CONFIG_INVALID", "Check the non-secret MCP deployment declaration, its exact tenant resource, and its agreement with the registered access settings.");
}
function record(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
function oneOf<T extends string>(value: unknown, supported: readonly T[]): value is T {
  return typeof value === "string" && (supported as readonly string[]).includes(value);
}
function loopback(value: string): boolean {
  const host = new URL(value).hostname;
  return host === "localhost" || host === "[::1]" || /^127(?:\.\d{1,3}){3}$/.test(host);
}
function checkedUrl(value: unknown, resource?: string): string {
  if (typeof value !== "string" || !safeUrl(value, true) || !/^https?:\/\/[^/@]+(?:\/|$)/.test(value) ||
      /[\x00-\x1f\x7f]|%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(value)) invalid();
  // Development loopback endpoints are never valid for a public resource, and
  // switching to HTTP on an HTTPS deployment is not a supported declaration.
  if (!isPublicHttpsUrl(value) && !(loopback(value) && (!resource || loopback(resource)))) invalid();
  if (resource?.startsWith("https://") && !value.startsWith("https://")) invalid();
  return value;
}
function scopeList(value: unknown): string[] {
  // RFC 6749 scope-token; never split arbitrary text or manufacture default scopes.
  if (!Array.isArray(value) || value.length > 64 || new Set(value).size !== value.length) invalid();
  const result: string[] = [];
  for (const scope of value) {
    if (typeof scope !== "string" || !scope.length || scope.length > 128 || /[^\x21\x23-\x5b\x5d-\x7e]/.test(scope)) invalid();
    result.push(scope);
  }
  return result;
}
function parseClient(value: unknown): OpenAiOAuthClient {
  if (!record(value)) invalid();
  if (value.mode === "dcr" || value.mode === "cimd") {
    if (!onlyOwnKeys(value, ["mode"])) invalid();
    return { mode: value.mode };
  }
  if (!onlyOwnKeys(value, ["mode", "clientId", "tokenEndpointAuthMethod"]) || value.mode !== "provided" ||
      typeof value.clientId !== "string" || !value.clientId.length || value.clientId.length > 512 || /[^\x21-\x7e]/.test(value.clientId)) invalid();
  const method = value.tokenEndpointAuthMethod;
  if (method === undefined) return { mode: "provided", clientId: value.clientId };
  if (!oneOf(method, AUTH_METHODS)) invalid();
  return { mode: "provided", clientId: value.clientId, tokenEndpointAuthMethod: method };
}

type RegisteredEntry = { type: OAuthType; resource: string; client: OpenAiOAuthClient; useRegisteredOAuthEndpoints: true };
type Entry = { type: "none"; resource: string } | RegisteredEntry | OAuthDeclaration;
function parseEntry(value: unknown): Entry {
  if (!record(value)) invalid();
  const resource = checkedUrl(value.resource);
  if (value.type === "none") {
    if (!onlyOwnKeys(value, ["type", "resource"])) invalid();
    return { type: "none", resource };
  }
  if (value.type !== "oauth" && value.type !== "mixed") invalid();
  const type = value.type, client = parseClient(value.client);
  if (value.useRegisteredOAuthEndpoints === true) {
    // One source for the issuer/endpoints/scopes; reject partial overrides and conflicts.
    if (!onlyOwnKeys(value, ["type", "resource", "client", "useRegisteredOAuthEndpoints"])) invalid();
    return { type, client, resource, useRegisteredOAuthEndpoints: true };
  }
  if (!onlyOwnKeys(value, ["type", "resource", "client", "authorizationServerBase", ...ENDPOINTS, ...SCOPE_LISTS, "oidcEnabled"])) invalid();
  const result: OAuthDeclaration = { type, client, authorizationServerBase: checkedUrl(value.authorizationServerBase, resource), resource };
  for (const key of ENDPOINTS) if (Object.hasOwn(value, key)) result[key] = checkedUrl(value[key], resource);
  for (const key of SCOPE_LISTS) if (Object.hasOwn(value, key)) result[key] = scopeList(value[key]);
  if (Object.hasOwn(value, "oidcEnabled")) {
    if (typeof value.oidcEnabled !== "boolean") invalid();
    result.oidcEnabled = value.oidcEnabled;
  }
  return result;
}
function selectEntry(configJson: string | undefined, slug: string): Entry | undefined {
  if (configJson === undefined) return;
  if (typeof configJson !== "string" || Buffer.byteLength(configJson, "utf8") > 64 * 1024) invalid();
  if (!configJson.trim()) return;
  let table: unknown;
  try { table = JSON.parse(configJson); } catch { invalid(); }
  if (!record(table) || Object.keys(table).length > 100) invalid();
  let selected: Entry | undefined;
  for (const [key, value] of Object.entries(table)) {
    if (!MCP_SLUG_PATTERN.test(key)) invalid();
    const entry = parseEntry(value); // Validate even unselected entries, but never borrow their fields.
    if (key === slug) selected = entry;
  }
  return selected;
}

function apiAuthKind(value: unknown) {
  if (typeof value !== "string") return "unknown";
  switch (value.toLowerCase()) {
    case "none": case "no auth": case "noauth": case "no_auth": case "no-auth": return "none";
    case "api key": case "api_key": case "api-key": case "apikey": return "key";
    case "bearer": case "bearer token": case "bearer_token": case "bearertoken": return "bearer";
    case "basic": case "basic auth": case "basic_auth": case "basicauth": return "basic";
    case "custom_header": case "custom header": return "header";
    case "oauth": case "oauth2": case "oauth 2.0": case "oauth2.0": return "oauth";
    case "oauth_user": case "user oauth": case "useroauth": case "oauthuser": case "oauth code":
    case "oauth_code": case "oauthcode": case "oauth_pkce": case "oauthpkce": return "user";
    default: return "unknown";
  }
}
function apiEvidence(api: OpenAiAuthApi, companyOffersOAuth: boolean): "noAuthApis" | "serviceCredentialApis" | "protectedApis" | "ambiguousApis" {
  if (!record(api)) return "ambiguousApis";
  const kinds = [api.authType, api.authtype, api.apiAuthType].filter(v => v !== undefined).map(apiAuthKind);
  const flow = record(api.oauth) ? api.oauth.flow : undefined;
  if (api.bodyMode === "multipart" || api.requiresAuth === true || kinds.includes("user") || flow === "authorization_code") return "protectedApis";
  const method = api.method === undefined ? "GET" : typeof api.method === "string" ? api.method.toUpperCase() : undefined;
  if (!oneOf(method, ["GET", "HEAD", "OPTIONS", "POST", "PUT", "PATCH", "DELETE"]) ||
      (api.bodyMode !== undefined && api.bodyMode !== "json") || (api.requiresAuth !== undefined && api.requiresAuth !== false) ||
      !kinds.length || new Set(kinds).size !== 1 || kinds[0] === "unknown") return "ambiguousApis";
  // Match the required OAuth tool scheme, not the fallback noauth in tools/list.
  const offersOAuth = companyOffersOAuth || api.authType === "oauth" || api.authType === "oauth2";
  if (offersOAuth && (method !== "GET" || api.authType === "bearer" || api.authType === "apikey")) return "protectedApis";
  // An OAuth subdocument without a projected flow may contain only upstream credentials.
  // Its presence is not evidence that a NONE row is public or OAuth is service-managed.
  if (api.oauth !== undefined && (!record(api.oauth) || flow !== "client_credentials" || kinds[0] !== "oauth")) return "ambiguousApis";
  if (kinds[0] === "oauth" && flow !== "client_credentials") return "ambiguousApis";
  if (kinds[0] === "none") return offersOAuth ? "ambiguousApis" : "noAuthApis";
  return "serviceCredentialApis";
}
function summarize(company?: OpenAiAuthCompany): OpenAiAuthEvidence {
  const strategy = company?.authStrategy;
  const registrationStrategy = strategy == null ? "absent" : record(strategy) && oneOf(strategy.strategyType, STRATEGIES) ? strategy.strategyType : "unknown";
  const hasRegisteredOAuthHints = !!strategy && ([strategy.authorizationServer, strategy.authorizationEndpoint, strategy.tokenEndpoint]
    .some(value => value !== undefined && value !== "") || (strategy.scopes !== undefined && !(Array.isArray(strategy.scopes) && !strategy.scopes.length)));
  const evidence: OpenAiAuthEvidence = { registrationStrategy, hasRegisteredOAuthHints, apiCount: 0, noAuthApis: 0, serviceCredentialApis: 0, protectedApis: 0, ambiguousApis: 0 };
  if (Array.isArray(company?.apis)) {
    const companyOffersOAuth = registrationStrategy === "oauth2" || !!strategy?.authorizationServer || !!strategy?.authorizationEndpoint;
    evidence.apiCount = company.apis.length;
    for (const api of company.apis) evidence[apiEvidence(api, companyOffersOAuth)]++; // Missing/sparse rows count as ambiguous.
  }
  return evidence;
}
function registeredOAuth(entry: RegisteredEntry, strategy: RegisteredStrategy): OAuthDeclaration {
  if (!record(strategy) || strategy.strategyType !== "oauth2") invalid();
  const { type, resource, client } = entry;
  // The company strategy labels these fields as MCP User OAuth. Reuse requires
  // explicit deployment attestation; neither a per-API client nor runtime discovery
  // (which can fall back to the first API or truncate issuer paths) is such evidence.
  return { type, client, resource, authorizationServerBase: checkedUrl(strategy.authorizationServer, resource),
    authorizationUrl: checkedUrl(strategy.authorizationEndpoint, resource), tokenUrl: checkedUrl(strategy.tokenEndpoint, resource),
    ...(strategy.scopes !== undefined && { baseScopes: scopeList(strategy.scopes) }) };
}

/**
 * Export metadata only. OAuth/mixed can describe a deployment proxy even when
 * registered tools are protected. Absent deployment config, only a nonempty,
 * consistently no-auth catalog can declare `none`. An exact slug/resource `none`
 * is the operator's declaration that known upstream credentials are service-managed;
 * it cannot override user OAuth, protected workspace tools, or ambiguous access.
 */
export function resolveOpenAiMcpAuth(configJson: string | undefined, slug: string, mcpUrl: string, company?: OpenAiCompanyProjection): OpenAiAuthResolution {
  if (typeof slug !== "string" || !MCP_SLUG_PATTERN.test(slug) ||
      checkedUrl(mcpUrl) !== `${new URL(mcpUrl).origin}/mcp/${slug}` || (company && company.mcpSlug !== slug)) invalid();
  const entry = selectEntry(configJson, slug);
  if (entry && entry.resource !== mcpUrl) invalid();
  const evidence = summarize(company);
  const compatibleWithPublic = evidence.registrationStrategy !== "oauth2" && evidence.registrationStrategy !== "unknown" &&
    !evidence.hasRegisteredOAuthHints && !evidence.protectedApis && !evidence.ambiguousApis &&
    (company?.apis === undefined || Array.isArray(company.apis));
  let auth: OpenAiMcpAuth;
  let source: OpenAiAuthStatus["source"] = "deployment_config";
  if (entry) {
    if (entry.type === "none") {
      if (!compatibleWithPublic) invalid();
      auth = { type: "none" }; // resource binds the declaration; it is not a field of the none extension.
    } else if ("useRegisteredOAuthEndpoints" in entry) {
      auth = registeredOAuth(entry, company?.authStrategy);
      source = "deployment_with_registered_endpoints";
    } else {
      auth = entry;
    }
  } else if (compatibleWithPublic && (evidence.registrationStrategy === "none" || evidence.registrationStrategy === "absent") &&
      evidence.apiCount > 0 && evidence.noAuthApis === evidence.apiCount) {
    auth = { type: "none" };
    source = "registered_no_user_auth";
  } else {
    return { authStatus: { status: "unresolved", runtimeTested: false, evidence, warnings: [{ code: "MCP_AUTH_UNRESOLVED",
      message: "MCP authentication is unresolved. Confirm the access required by every tool. Upstream API credentials, token passthrough and protected-resource metadata do not establish MCP client authentication." }] } };
  }
  return { auth, authStatus: { status: "deployment_configured", type: auth.type, source, runtimeTested: false, evidence,
    ...(auth.type !== "none" && { clientMode: auth.client.mode }), warnings: [
      { code: "MCP_AUTH_DEPLOYMENT_CONFIG_UNTESTED", message: auth.type === "none"
        ? "No user authentication is declared, not runtime tested. Test every intended public tool signed out; listing tools is not proof they execute anonymously."
        : "MCP auth is deployment configuration, not runtime tested. Verify discovery, issuer identity, client registration, consent, scopes and token audience on the deployed resource." },
      { code: "MCP_AUTH_SCHEMA_REVIEW_REQUIRED", message: "Confirm the OpenAI server-level auth extension with the current portal. Local checks do not establish portal acceptance." },
    ] } };
}
