import { z } from "zod";
import type { OpenAiAuthCompany } from "./openAiMcpAuth";

export const SCHEMAS = Object.freeze({
  plugin: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  mcp: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
});
export const SOURCES = Object.freeze([
  "https://developers.openai.com/plugins/build/plugins",
  "https://developers.openai.com/plugins/deploy/submission",
  "https://developers.openai.com/plugins/deploy/submission-errors",
  "https://developers.openai.com/plugins/plugin-guidelines",
  SCHEMAS.plugin, SCHEMAS.mcp,
].map((url) => Object.freeze({ url, retrievedOn: "2026-11-28" })));

export const FINAL_LIMITS = Object.freeze({
  name: 64, version: 64, displayName: 30, shortDescription: 30,
  longDescription: 4000, developerName: 80, websiteURL: 1024,
  supportURL: 1024, privacyPolicyURL: 1024, termsOfServiceURL: 1024,
  defaultPrompt: { count: 3, characters: 128 },
});
export const CATEGORIES = [
  "Productivity", "Creativity", "Developer Tools", "Business & Operations", "Data & Analytics",
  "Communication", "Education & Research", "Security", "Finance", "Healthcare", "Travel", "Entertainment", "Other",
] as const;
export const LOGO_LIMITS = Object.freeze({
  maxBytes: 1024 * 1024, minDimension: 48, maxDimension: 1024,
  format: "PNG", square: true,
});
export const LISTING_FIELDS = [
  "displayName", "shortDescription", "longDescription", "developerName", "category",
  "websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL", "defaultPrompt",
] as const;
export const REQUIRED_LISTING_FIELDS = LISTING_FIELDS.filter((field) => field !== "defaultPrompt");
export const REVIEW_INPUT_LIMITS = Object.freeze({ demoRecordingUrl: 2048, releaseNotes: 4000 });
export const PACKAGE_REQUIREMENTS = Object.freeze({
  finalLimits: FINAL_LIMITS, categories: CATEGORIES, reviewInputLimits: REVIEW_INPUT_LIMITS,
  logo: LOGO_LIMITS, requiredListingFields: REQUIRED_LISTING_FIELDS,
  optionalListingFields: ["defaultPrompt"], sources: SOURCES,
});

export class OpenAiExportError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message);
    this.name = "OpenAiExportError";
  }
}
export interface OpenAiWarning { code: string; message: string }
export const PACKAGE_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MCP_SLUG_PATTERN = /^[a-z0-9-]{1,128}$/;
const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*)?(?:\+[0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*)?$/;
const controls = /[\u0000-\u0009\u000b-\u000c\u000e-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060\u2066-\u2069\ufeff]/;
const text = (max: number) => z.string().max(max).refine((value) => value.trim().length > 0 && !controls.test(value));
const singleLine = (max: number) => text(max).refine((value) => !/[\r\n]/.test(value));
const isLoopback = (hostname: string) => ["localhost", "[::1]"].includes(hostname) || hostname.startsWith("127.");

// Issuers and MCP resources use exact identifiers, not normalized URL paths.
export function safeUrl(value: string, allowLoopbackHttp = false): boolean {
  if (value.length > 2048 || /[\s\\?#]/.test(value) || !/^https?:\/\//.test(value)) return false;
  if (/%(?:2e|2f|5c)/i.test(value) || /\/(?:\.|\.\.)(?:\/|$)/.test(value)) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password && !!url.hostname &&
      (url.protocol === "https:" || (allowLoopbackHttp && url.protocol === "http:" && isLoopback(url.hostname)));
  } catch { return false; }
}
export function isPublicHttpsUrl(value: string): boolean {
  if (!safeUrl(value)) return false;
  const host = new URL(value).hostname.toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[")) return /^\[[23][0-9a-f]{3}:/.test(host);
  return host.includes(".") && !/\.(?:localhost|local|internal|lan)$/.test(host) &&
    !/^(?:0|10|127)\.|^169\.254\.|^172\.(?:1[6-9]|2\d|3[01])\.|^192\.168\.|^100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|^(?:22[4-9]|23\d|24\d|25[0-5])\./.test(host);
}
const listingUrl = (max: number) => z.string().max(max).refine(isPublicHttpsUrl);
const recordingUrl = z.string().max(REVIEW_INPUT_LIMITS.demoRecordingUrl).refine((value) => {
  const [base] = value.split("?");
  if (!isPublicHttpsUrl(base) || /[#\s\\]/.test(value)) return false;
  return [...new URL(value).searchParams].every(([k, v]) => ["v", "t", "start"].includes(k) && /^[\w-]{1,128}$/.test(v));
});
const exportInputSchema = z.object({
  mode: z.enum(["draft", "submission"]).optional(),
  publishingRightsConfirmed: z.boolean().optional(),
  name: z.string().min(1).max(FINAL_LIMITS.name).regex(PACKAGE_NAME_PATTERN).optional(),
  version: z.string().max(FINAL_LIMITS.version).regex(SEMVER_PATTERN).optional(),
  displayName: singleLine(FINAL_LIMITS.displayName).optional(),
  shortDescription: singleLine(FINAL_LIMITS.shortDescription).optional(),
  longDescription: text(FINAL_LIMITS.longDescription).optional(),
  developerName: singleLine(FINAL_LIMITS.developerName).optional(),
  category: z.enum(CATEGORIES).optional(),
  websiteURL: listingUrl(FINAL_LIMITS.websiteURL).optional(),
  supportURL: listingUrl(FINAL_LIMITS.supportURL).optional(),
  privacyPolicyURL: listingUrl(FINAL_LIMITS.privacyPolicyURL).optional(),
  termsOfServiceURL: listingUrl(FINAL_LIMITS.termsOfServiceURL).optional(),
  demoRecordingUrl: recordingUrl.optional(),
  releaseNotes: text(REVIEW_INPUT_LIMITS.releaseNotes).optional(),
  defaultPrompt: z.array(singleLine(FINAL_LIMITS.defaultPrompt.characters).refine((s) => !/(?:^|\s)@[\w-]+/.test(s)))
    .max(FINAL_LIMITS.defaultPrompt.count).refine((items) => new Set(items.map((s) => s.normalize("NFKC").trim().replace(/\s+/g, " "))).size === items.length).optional(),
  logoPng: z.string().min(1).max(4 * Math.ceil(LOGO_LIMITS.maxBytes / 3) + "data:image/png;base64,".length).optional(),
}).strict();
export type OpenAiExportInput = z.infer<typeof exportInputSchema>;
export function onlyOwnKeys(value: unknown, allowed: readonly string[]): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return (prototype === Object.prototype || prototype === null) &&
    Reflect.ownKeys(value).every((key) => typeof key === "string" && allowed.includes(key));
}
export function parseOpenAiExportInput(input: unknown): OpenAiExportInput {
  const parsed = onlyOwnKeys(input, Object.keys(exportInputSchema.shape)) ? exportInputSchema.safeParse(input) : undefined;
  if (!parsed?.success) {
    const key = parsed?.error.issues[0]?.path[0];
    const hint = key === "shortDescription" ? "Short description must be one line of at most 30 characters." :
      key === "longDescription" ? "Description must contain supported text and be at most 4,000 characters." :
      typeof key === "string" && Object.hasOwn(exportInputSchema.shape, key) ? `Check ${key} against the package requirements.` : "Use only the supported public listing and review fields.";
    throw new OpenAiExportError(400, "INVALID_EXPORT_INPUT", hint);
  }
  return parsed.data;
}

export interface OpenAiDeploymentEnvironment { publicBaseUrl?: string; nodeEnv?: string; port?: string; authConfigJson?: string }
export interface OpenAiCompanyProjection extends OpenAiAuthCompany { mcpSlug?: string }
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
  if (!safeUrl(base, !production) || (production && !isPublicHttpsUrl(base))) {
    throw new OpenAiExportError(503, "PUBLIC_BASE_URL_INVALID", "PUBLIC_BASE_URL must be public credential-free HTTPS, or localhost HTTP in development, without query or fragment.");
  }
  return `${new URL(base).origin}/mcp/${mcpSlug}`;
}

export { resolveOpenAiMcpAuth } from "./openAiMcpAuth";
