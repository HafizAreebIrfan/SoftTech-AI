import { strToU8, zipSync } from "fflate";
import {
  canonicalMcpUrl, EXTERNAL_CHECKS, FINAL_LIMITS, LISTING_FIELDS,
  OpenAiCompanyProjection, OpenAiDeploymentEnvironment, OpenAiExportError,
  OpenAiExportInput, OpenAiWarning, PACKAGE_NAME_PATTERN, PACKAGE_REQUIREMENTS,
  parseOpenAiExportInput, requireMcpSlug, REQUIRED_LISTING_FIELDS, resolveOpenAiMcpAuth, SCHEMAS, SOURCES,
} from "./openAiPluginConfig";
import { normalizeOpenAiLogo } from "./openAiPluginPng";

export function previewOpenAiPluginPackage(company: OpenAiCompanyProjection, environment: OpenAiDeploymentEnvironment) {
  const packageName = requireMcpSlug(company);
  const mcpUrl = canonicalMcpUrl(packageName, environment);
  const { authStatus } = resolveOpenAiMcpAuth(environment.authConfigJson, packageName, mcpUrl);
  return { mcpUrl, packageName, requirements: PACKAGE_REQUIREMENTS, authStatus };
}
export type OpenAiPluginPackagePreview = ReturnType<typeof previewOpenAiPluginPackage>;

export function buildOpenAiPluginPackage(company: OpenAiCompanyProjection, body: unknown, environment: OpenAiDeploymentEnvironment) {
  const input: OpenAiExportInput = parseOpenAiExportInput(body);
  const slug = requireMcpSlug(company);
  const name = input.name ?? slug;
  if (name.length > FINAL_LIMITS.name || !PACKAGE_NAME_PATTERN.test(name)) {
    throw new OpenAiExportError(409, "PACKAGE_NAME_INVALID", "The existing MCP slug cannot be used as a package name. Supply an explicit valid public package name; the MCP slug will not be changed.");
  }
  const version = input.version ?? "0.1.0";
  const mcpUrl = canonicalMcpUrl(slug, environment);
  const { auth, authStatus } = resolveOpenAiMcpAuth(environment.authConfigJson, slug, mcpUrl);
  const logo = normalizeOpenAiLogo(input.logoPng);
  const publicInterface: Record<string, string | string[]> = {};
  for (const field of LISTING_FIELDS) {
    if (input[field] !== undefined) publicInterface[field] = input[field];
  }
  if (logo) {
    publicInterface.logo = "./assets/logo.png";
    publicInterface.composerIcon = "./assets/logo.png";
  }
  const author: { name?: string; url?: string } = {};
  if (input.developerName !== undefined) author.name = input.developerName;
  if (input.websiteURL !== undefined) author.url = input.websiteURL;
  const plugin = {
    $schema: SCHEMAS.plugin, name, version,
    description: input.shortDescription ?? input.longDescription ?? "",
    author,
    extensions: { "com.openai": { interface: publicInterface } },
  };
  const mcp = {
    $schema: SCHEMAS.mcp,
    mcpServers: {
      [slug]: {
        type: "streamable-http", url: mcpUrl,
        ...(auth ? { extensions: { "com.openai": { auth } } } : {}),
      },
    },
  };
  const missingFields = REQUIRED_LISTING_FIELDS.filter((field) => input[field] === undefined);
  const finalLimitViolations: Array<{ field: string; limit: number; actual: number }> = [];
  for (const field of LISTING_FIELDS) {
    if (field === "defaultPrompt") {
      input.defaultPrompt?.forEach((prompt, index) => {
        if (prompt.length > FINAL_LIMITS.defaultPrompt.characters) finalLimitViolations.push({ field: `defaultPrompt[${index}]`, limit: FINAL_LIMITS.defaultPrompt.characters, actual: prompt.length });
      });
    } else if (typeof input[field] === "string" && input[field].length > FINAL_LIMITS[field]) {
      finalLimitViolations.push({ field, limit: FINAL_LIMITS[field], actual: input[field].length });
    }
  }
  const warnings: OpenAiWarning[] = [...authStatus.warnings, {
    code: "CATEGORY_SELECTION_REQUIRED",
    message: "Select an accurate supported category in the submission portal; this draft does not infer a category.",
  }];
  if (new URL(mcpUrl).protocol !== "https:" || ["localhost", "127.0.0.1", "[::1]"].includes(new URL(mcpUrl).hostname)) {
    warnings.push({ code: "MCP_URL_DEVELOPMENT_ONLY", message: "This local development MCP URL is not a remote HTTPS submission endpoint." });
  }
  if (missingFields.length) warnings.push({ code: "LISTING_FIELDS_MISSING", message: "Public listing fields are missing; no company or legal values were invented." });
  if (finalLimitViolations.length) warnings.push({ code: "FINAL_LISTING_LIMITS_EXCEEDED", message: "Some draft upload values exceed final listing limits. Edit them before submission." });
  if (!logo) warnings.push({ code: "LOGO_MISSING", message: "Supply an owned PNG logo/composer icon before submission. No placeholder asset was created." });
  const report = {
    status: "draft", draft: true, readyForSubmission: false,
    packageName: name, version, mcpUrl,
    validationScope: "Local allowlisted inputs, bounded PNG decoding and ZIP assembly only. Schema declarations are not remote validation.",
    runtimeTested: false, authTested: false, portalTested: false, reviewApproved: false,
    authStatus, warnings, missingFields,
    missingAssets: logo ? [] : ["logo", "composerIcon"],
    finalLimitViolations, requirements: PACKAGE_REQUIREMENTS,
    externalChecks: EXTERNAL_CHECKS, sources: SOURCES,
  };
  const readme = [
    "# OpenAI plugin package — DRAFT", "",
    "This package is a draft, not a submission-ready, approved or runtime-tested integration.",
    "No database records were written. No OAuth provider, MCP runtime, simulation or deployment was changed.",
    "Only explicit public listing inputs and the existing MCP slug are used; absent company/legal/asset values are not invented.", "",
    "## Contents", "- plugin.json: Agent Plugins 1.0.0 identity and supplied OpenAI interface fields.",
    "- mcp.json: the canonical remote MCP endpoint; no upstream API IDs, headers, tokens or secrets.",
    "- validation-report.json: missing listing fields/assets, final-limit violations and external checks.",
    ...(logo ? ["- assets/logo.png: decoded/re-encoded PNG, shared by logo and composerIcon; metadata removed."] : ["- No logo supplied; there are no asset placeholders."]), "",
    "## Authentication", ...authStatus.warnings.map((warning) => `${warning.code}: ${warning.message}`),
    "Only separately supplied non-secret deployment configuration can declare MCP OAuth. Stored upstream OAuth/passthrough is never used.",
    "No auth extension means unresolved, not unauthenticated. Client secrets belong in secure connection setup, never this ZIP.", "",
    "## Before submission",
    "Review validation-report.json and satisfy final listing limits, which are stricter than draft upload limits.",
    "Supply accurate developer and legal URLs, owned assets, exactly five positive and three negative cases for initial MCP review, a demo video and release notes.",
    "Select an accurate supported category in the submission portal. defaultPrompt is optional.",
    "MCP authentication/runtime, schemas, legal links, review approval and portal import/acceptance were NOT tested.",
    "Test the real endpoint and auth flow externally, then complete the current submission/review process.", "",
    "## Sources", ...SOURCES.map((source) => `- ${source.url} (retrieved ${source.retrievedOn})`), "",
  ].join("\n");
  const json = (value: unknown) => strToU8(`${JSON.stringify(value, null, 2)}\n`);
  const files: Record<string, Uint8Array> = {
    "plugin.json": json(plugin), "mcp.json": json(mcp),
    "README.md": strToU8(readme), "validation-report.json": json(report),
  };
  if (logo) files["assets/logo.png"] = logo;
  // Local calendar construction produces identical DOS timestamp bytes in every TZ.
  const zip = Buffer.from(zipSync(files, { level: 6, mtime: new Date(2000, 0, 1, 0, 0, 0) }));
  return { filename: `${name}-${version}-openai-draft.zip`, zip, report };
}
