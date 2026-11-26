import { z } from "zod";

export const SCHEMAS = Object.freeze({
  plugin: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  mcp: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
});
export const SOURCES = Object.freeze([
  "https://developers.openai.com/plugins/build/plugins",
  "https://developers.openai.com/plugins/deploy/submission",
  "https://developers.openai.com/plugins/deploy/submission-errors",
  SCHEMAS.plugin,
  SCHEMAS.mcp,
].map((url) => Object.freeze({ url, retrievedOn: "2026-11-01" })));

// Import/upload ceilings are deliberately distinct from final listing limits.
export const FINAL_LIMITS = Object.freeze({
  name: 64, version: 64, displayName: 30, shortDescription: 30,
  longDescription: 4000, developerName: 80, websiteURL: 1024,
  supportURL: 1024, privacyPolicyURL: 1024, termsOfServiceURL: 1024,
  defaultPrompt: { count: 3, characters: 128 },
});
export const UPLOAD_LIMITS = Object.freeze({
  ...FINAL_LIMITS, displayName: 80, shortDescription: 240, developerName: 120,
  websiteURL: 2048, supportURL: 2048, privacyPolicyURL: 2048,
  termsOfServiceURL: 2048, defaultPrompt: { count: 3, characters: 512 },
});
export const LOGO_LIMITS = Object.freeze({
  maxBytes: 1024 * 1024, minDimension: 48, maxDimension: 1024,
  format: "PNG", square: true,
});
export const LISTING_FIELDS = [
  "displayName", "shortDescription", "longDescription", "developerName",
  "websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL",
  "defaultPrompt",
] as const;
export const REQUIRED_LISTING_FIELDS = LISTING_FIELDS.filter((field) => field !== "defaultPrompt");
export const EXTERNAL_CHECKS = Object.freeze([
  { code: "MCP_RUNTIME", status: "not_tested", description: "Test the real remote MCP endpoint and tool behavior." },
  { code: "MCP_AUTH", status: "not_tested", description: "Test discovery, issuer identity, client registration, consent, scopes, token audience and refresh." },
  { code: "POSITIVE_TEST_CASES", status: "not_supplied", requiredCount: 5, description: "Supply exactly five positive test cases for initial MCP review." },
  { code: "NEGATIVE_TEST_CASES", status: "not_supplied", requiredCount: 3, description: "Supply exactly three negative test cases for initial MCP review." },
  { code: "CATEGORY_SELECTION", status: "not_supplied", description: "Select an accurate supported category in the submission portal; no category is inferred." },
  { code: "DEMO_VIDEO", status: "not_supplied", description: "Record a demo of real supported workflows." },
  { code: "RELEASE_NOTES", status: "not_supplied", description: "Supply release notes for review." },
  { code: "LISTING_LEGAL_ASSETS", status: "not_tested", description: "Review listing accuracy, legal URLs, asset rights and any screenshots required by the portal." },
  { code: "SCHEMA_VALIDATION", status: "not_tested", description: "Validate with the current Agent Plugins and OpenAI validators; schema URLs are declarations, not proof of validation." },
  { code: "PORTAL_ACCEPTANCE", status: "not_tested", description: "Import and verify the package in the submission portal." },
  { code: "REVIEW_APPROVAL", status: "not_tested", description: "Complete external review; this exporter grants no approval." },
]);
export const PACKAGE_REQUIREMENTS = Object.freeze({
  draft: true, uploadLimits: UPLOAD_LIMITS, finalLimits: FINAL_LIMITS,
  logo: LOGO_LIMITS, requiredListingFields: REQUIRED_LISTING_FIELDS,
  optionalListingFields: ["defaultPrompt"],
  externalChecks: EXTERNAL_CHECKS, sources: SOURCES,
});

export class OpenAiExportError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message);
    this.name = "OpenAiExportError";
  }
}

export const PACKAGE_NAME_PATTERN = /^(?!.*(?:--|\.\.))[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/;
const MCP_SLUG_PATTERN = /^[a-z0-9-]{1,128}$/;
const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*)?(?:\+[0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*)?$/;
const controls = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const text = (max: number) => z.string().max(max).refine(
  (value) => value.trim().length > 0 && !controls.test(value),
);
const singleLine = (max: number) => text(max).refine((value) => !/[\r\n\t]/.test(value));
const isLoopback = (hostname: string) => ["localhost", "127.0.0.1", "[::1]"].includes(hostname);

// Only public, credential-free URLs. Do not fetch them or serialize URL-normalized
// OAuth issuer/endpoint paths: the exact deployment-supplied identifier matters.
function safeUrl(value: string, allowLoopbackHttp = false): boolean {
  if (value.length > 2048 || /[\s\\?#]/.test(value) || !/^https?:\/\//.test(value)) return false;
  if (/%(?:2e|2f|5c)/i.test(value) || /\/(?:\.|\.\.)(?:\/|$)/.test(value)) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password && !!url.hostname &&
      (url.protocol === "https:" || (allowLoopbackHttp && url.protocol === "http:" && isLoopback(url.hostname)));
  } catch { return false; }
}
const listingUrl = (max: number) => z.string().max(max).refine((value) => safeUrl(value));
const exportInputSchema = z.object({
  name: z.string().min(1).max(UPLOAD_LIMITS.name).regex(PACKAGE_NAME_PATTERN).optional(),
  version: z.string().max(UPLOAD_LIMITS.version).regex(SEMVER_PATTERN).optional(),
  displayName: singleLine(UPLOAD_LIMITS.displayName).optional(),
  shortDescription: singleLine(UPLOAD_LIMITS.shortDescription).optional(),
  longDescription: text(UPLOAD_LIMITS.longDescription).optional(),
  developerName: singleLine(UPLOAD_LIMITS.developerName).optional(),
  websiteURL: listingUrl(UPLOAD_LIMITS.websiteURL).optional(),
  supportURL: listingUrl(UPLOAD_LIMITS.supportURL).optional(),
  privacyPolicyURL: listingUrl(UPLOAD_LIMITS.privacyPolicyURL).optional(),
  termsOfServiceURL: listingUrl(UPLOAD_LIMITS.termsOfServiceURL).optional(),
  defaultPrompt: z.array(text(UPLOAD_LIMITS.defaultPrompt.characters)).max(UPLOAD_LIMITS.defaultPrompt.count).optional(),
  logoPng: z.string().min(1).max(4 * Math.ceil(LOGO_LIMITS.maxBytes / 3) + "data:image/png;base64,".length).optional(),
}).strict();
export type OpenAiExportInput = z.infer<typeof exportInputSchema>;
function onlyOwnKeys(value: unknown, allowed: readonly string[]): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return (prototype === Object.prototype || prototype === null) &&
    Reflect.ownKeys(value).every((key) => typeof key === "string" && allowed.includes(key));
}
export function parseOpenAiExportInput(input: unknown): OpenAiExportInput {
  // Zod deliberately ignores __proto__; reject it (and every other unlisted key)
  // ourselves before schema parsing, including keys with undefined values.
  const parsed = onlyOwnKeys(input, Object.keys(exportInputSchema.shape))
    ? exportInputSchema.safeParse(input) : undefined;
  if (!parsed?.success) {
    // Never echo unknown keys, supplied values or Zod's raw diagnostic data.
    throw new OpenAiExportError(400, "INVALID_EXPORT_INPUT", "Export body must contain only supported public listing fields within the documented upload limits.");
  }
  return parsed.data;
}

export interface OpenAiDeploymentEnvironment {
  publicBaseUrl?: string;
  nodeEnv?: string;
  port?: string;
  authConfigJson?: string;
}
export interface OpenAiCompanyProjection { mcpSlug?: string }
export function requireMcpSlug(company: OpenAiCompanyProjection): string {
  if (typeof company?.mcpSlug !== "string" || !MCP_SLUG_PATTERN.test(company.mcpSlug)) {
    throw new OpenAiExportError(409, "MCP_SLUG_UNAVAILABLE", "A valid existing MCP slug is required. This exporter does not create or change it.");
  }
  return company.mcpSlug;
}
export function canonicalMcpUrl(mcpSlug: string, environment: OpenAiDeploymentEnvironment): string {
  requireMcpSlug({ mcpSlug });
  const production = environment.nodeEnv === "production";
  let base = environment.publicBaseUrl;
  if (!base) {
    if (production) throw new OpenAiExportError(503, "PUBLIC_BASE_URL_REQUIRED", "PUBLIC_BASE_URL must be configured for production exports.");
    const port = environment.port || "4100";
    if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
      throw new OpenAiExportError(503, "PUBLIC_BASE_URL_INVALID", "The development port must be a valid TCP port.");
    }
    base = `http://localhost:${Number(port)}`;
  }
  if (!safeUrl(base, !production) || (production && isLoopback(new URL(base).hostname))) {
    throw new OpenAiExportError(503, "PUBLIC_BASE_URL_INVALID", "PUBLIC_BASE_URL must be credential-free HTTPS, or localhost HTTP in development, without query or fragment.");
  }
  // Match the existing public integration hub and mounted /mcp/:mcpSlug route.
  const canonicalBase = new URL(base).origin;
  return `${canonicalBase}/mcp/${mcpSlug}`;
}

const oauthUrl = z.string().max(2048).refine((value) => safeUrl(value, true));
// These deployment arrays are the only source of exported scopes. Requests and
// stored API auth are deliberately not inputs to this resolver.
const scopes = z.array(z.string().min(1).max(128).regex(/^[\x21\x23-\x5b\x5d-\x7e]+$/)).max(64)
  .refine((values) => new Set(values).size === values.length);
const oauthClient = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("provided"),
    clientId: z.string().min(1).max(512).regex(/^[\x21-\x7e]+$/),
    tokenEndpointAuthMethod: z.enum(["none", "client_secret_basic", "client_secret_post", "private_key_jwt"]).optional(),
  }).strict(),
  z.object({ mode: z.literal("dcr") }).strict(),
  z.object({ mode: z.literal("cimd") }).strict(),
]);
const oauthSchema = z.object({
  type: z.literal("oauth"),
  client: oauthClient,
  authorizationServerBase: oauthUrl,
  resource: oauthUrl,
  authorizationUrl: oauthUrl.optional(),
  tokenUrl: oauthUrl.optional(),
  registrationUrl: oauthUrl.optional(),
  baseScopes: scopes.optional(),
  defaultScopes: scopes.optional(),
  oidcEnabled: z.boolean().optional(),
  oidcConfigurationUrl: oauthUrl.optional(),
  oidcUserinfoEndpoint: oauthUrl.optional(),
  oidcScopesSupported: scopes.optional(),
}).strict();
export type OpenAiMcpAuth = z.infer<typeof oauthSchema>;
export interface OpenAiWarning { code: string; message: string }
export interface OpenAiAuthStatus {
  status: "unresolved" | "deployment_configured";
  runtimeTested: false;
  clientMode?: OpenAiMcpAuth["client"]["mode"];
  warnings: OpenAiWarning[];
}
export interface OpenAiAuthResolution { auth?: OpenAiMcpAuth; authStatus: OpenAiAuthStatus }
const invalidAuth = () => new OpenAiExportError(503, "MCP_AUTH_CONFIG_INVALID", "OPENAI_MCP_AUTH_CONFIG_JSON must contain only supported non-secret deployment OAuth configuration, with a resource matching the canonical MCP URL.");

/** Pure: no env access, DB, discovery requests, logging, or upstream OAuth inference. */
export function resolveOpenAiMcpAuth(configJson: string | undefined, mcpSlug: string, mcpUrl: string): OpenAiAuthResolution {
  let selected: OpenAiMcpAuth | undefined;
  if (configJson?.trim()) {
    if (Buffer.byteLength(configJson, "utf8") > 64 * 1024) throw invalidAuth();
    let table: unknown;
    try { table = JSON.parse(configJson); } catch { throw invalidAuth(); }
    if (!table || typeof table !== "object" || Array.isArray(table)) throw invalidAuth();
    const entries = Object.entries(table);
    if (entries.length > 100) throw invalidAuth();
    for (const [slug, value] of entries) {
      if (!MCP_SLUG_PATTERN.test(slug) || !onlyOwnKeys(value, Object.keys(oauthSchema.shape))) throw invalidAuth();
      const clientFields = (value.client as { mode?: unknown })?.mode === "provided"
        ? ["mode", "clientId", "tokenEndpointAuthMethod"] : ["mode"];
      if (!onlyOwnKeys(value.client, clientFields)) throw invalidAuth();
      const parsed = oauthSchema.safeParse(value);
      if (!parsed.success) throw invalidAuth();
      if (slug === mcpSlug) selected = parsed.data;
    }
  }
  if (!selected) {
    return { authStatus: { status: "unresolved", runtimeTested: false, warnings: [{
      code: "MCP_AUTH_UNRESOLVED",
      message: "MCP authentication is unresolved. No auth extension was emitted; upstream API OAuth or passthrough does not establish MCP client authentication.",
    }] } };
  }
  if (selected.resource !== mcpUrl) throw invalidAuth();
  if (new URL(mcpUrl).protocol === "https:") {
    // A public HTTPS MCP deployment cannot declare insecure OAuth endpoints.
    for (const key of ["authorizationServerBase", "authorizationUrl", "tokenUrl", "registrationUrl", "oidcConfigurationUrl", "oidcUserinfoEndpoint"] as const) {
      if (selected[key] && !selected[key].startsWith("https://")) throw invalidAuth();
    }
  }
  return { auth: selected, authStatus: {
    status: "deployment_configured", runtimeTested: false, clientMode: selected.client.mode,
    warnings: [{
      code: "MCP_AUTH_DEPLOYMENT_CONFIG_UNTESTED",
      message: "MCP auth is deployment configuration, not runtime tested. Discovery, issuer identity, client registration, consent, scopes and token audience still require external verification.",
    }, {
      code: "MCP_AUTH_SCHEMA_REVIEW_REQUIRED",
      message: "OpenAI documents server-level auth extensions; confirm acceptance with current Agent Plugins validators and the portal. No remote schema validation was performed.",
    }],
  } };
}
