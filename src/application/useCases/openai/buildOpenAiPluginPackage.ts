import { strToU8, zipSync } from "fflate";
import {
  canonicalMcpUrl, FINAL_LIMITS, isPublicHttpsUrl, LISTING_FIELDS,
  OpenAiCompanyProjection, OpenAiDeploymentEnvironment, OpenAiExportError,
  OpenAiExportInput, OpenAiWarning, PACKAGE_NAME_PATTERN, PACKAGE_REQUIREMENTS,
  parseOpenAiExportInput, requireMcpSlug, REQUIRED_LISTING_FIELDS, SCHEMAS, SOURCES,
} from "./openAiPluginConfig";
import { resolveOpenAiMcpAuth } from "./openAiMcpAuth";
import { checkOpenAiPackageSchemas } from "./openAiPackageSchemas";
import { normalizeOpenAiLogo } from "./openAiPluginPng";
import { buildReviewMaterials, buildSubmissionGuide, type OpenAiReviewCases } from "./openAiSubmissionGuide";

function companyConnection(company: OpenAiCompanyProjection, environment: OpenAiDeploymentEnvironment) {
  const slug = requireMcpSlug(company);
  const mcpUrl = canonicalMcpUrl(slug, environment);
  return { slug, mcpUrl, ...resolveOpenAiMcpAuth(environment.authConfigJson, slug, mcpUrl, company) };
}

export function previewOpenAiPluginPackage(company: OpenAiCompanyProjection, environment: OpenAiDeploymentEnvironment) {
  const { slug, mcpUrl, authStatus } = companyConnection(company, environment);
  return { mcpUrl, packageName: slug, requirements: PACKAGE_REQUIREMENTS, authStatus };
}
export type OpenAiPluginPackagePreview = ReturnType<typeof previewOpenAiPluginPackage>;

function reviewChecks(input: OpenAiExportInput, cases: OpenAiReviewCases, authType?: string) {
  return [
    { code: "PUBLISHER", status: "customer_action", description: "Select your verified OpenAI developer identity and match it to your listing, support, and legal pages." },
    { code: "PUBLIC_LINKS_AND_RIGHTS", status: "not_tested", description: "Open all four public pages without signing in. Confirm their contents and your rights to the branding and services." },
    { code: "DOMAIN_VERIFICATION", status: "not_tested", description: "Serve the exact plain-text token at the portal’s specified challenge URL on the MCP domain or an eligible parent." },
    { code: "MCP_RUNTIME", status: "not_tested", description: "Connect the production endpoint, pass the portal tool scan, and exercise each advertised tool and UI with safe test data." },
    { code: "MCP_AUTH", status: "not_tested", description: authType === "none" ? "Test each intended public workflow without credentials. A public tools/list response is not proof of public tool execution." : "Verify the intended access rules, OAuth discovery, resource/audience, callback, consent and token handling using a dedicated test account where sign-in is required." },
    { code: "POSITIVE_TEST_CASES", status: "customer_action", requiredCount: 5, starterCount: cases.positive?.length ?? 0, description: "Finish and run five positive cases with real test inputs and observable results. An editable starter in plugin.json is not an executed test." },
    { code: "NEGATIVE_TEST_CASES", status: "customer_action", requiredCount: 3, starterCount: cases.negative.length, description: "Finish and run three cases where the plugin should clarify, refuse, or safely do nothing. The negative starter in plugin.json has not been run." },
    { code: "DEMO_VIDEO", status: input.demoRecordingUrl ? "provided_not_verified" : "not_supplied", description: "Provide a walkthrough of the tested workflows and check that reviewers can open it." },
    { code: "RELEASE_NOTES", status: input.releaseNotes ? "provided" : "not_supplied", description: "Describe this release in the review details." },
    { code: "PORTAL_ACCEPTANCE", status: "not_tested", description: "Upload through With MCP and resolve required findings in Metadata & Skills and MCPs." },
    { code: "REVIEW_APPROVAL", status: "not_checked", description: "The publisher submits for review; only OpenAI can approve the release." },
  ];
}

export function buildOpenAiPluginPackage(company: OpenAiCompanyProjection, body: unknown, environment: OpenAiDeploymentEnvironment) {
  const input = parseOpenAiExportInput(body);
  const { slug, mcpUrl, auth, authStatus } = companyConnection(company, environment);
  const name = input.name ?? slug;
  if (name.length > FINAL_LIMITS.name || !PACKAGE_NAME_PATTERN.test(name)) {
    throw new OpenAiExportError(409, "PACKAGE_NAME_INVALID", "Supply a public package name using lowercase letters, numbers and single hyphens. This does not rename your MCP server.");
  }
  const version = input.version ?? "0.1.0";
  const logo = normalizeOpenAiLogo(input.logoPng);
  const missingFields = REQUIRED_LISTING_FIELDS.filter((field) => input[field] === undefined);
  const missingAssets = logo ? [] : ["logo", "composerIcon"];
  const blockers: OpenAiWarning[] = [];
  if (missingFields.length) blockers.push({ code: "LISTING_FIELDS_MISSING", message: `Supply the following listing fields: ${missingFields.join(", ")}.` });
  if (!logo) blockers.push({ code: "LOGO_MISSING", message: "Add a square PNG logo you are authorized to use." });
  if (!isPublicHttpsUrl(mcpUrl)) blockers.push({ code: "MCP_URL_DEVELOPMENT_ONLY", message: "Configure the public HTTPS MCP endpoint before preparing an upload." });
  if (!auth) blockers.push({ code: "MCP_AUTH_UNRESOLVED", message: "Confirm the MCP endpoint’s access settings. Upstream API credentials do not establish client authentication." });
  if (!input.publishingRightsConfirmed) blockers.push({ code: "PUBLISHING_RIGHTS_UNCONFIRMED", message: "Confirm you may publish under this identity and use the supplied links and logo." });
  if (!company.apis?.length) blockers.push({ code: "NO_REGISTERED_TOOLS", message: "Register the tools this MCP server will offer before preparing an upload." });
  if (input.mode === "submission" && blockers.length) {
    throw new OpenAiExportError(422, "PACKAGE_INCOMPLETE", blockers.map(({ message }) => message).join(" "));
  }
  const readyForUpload = blockers.length === 0;
  const mode = input.mode ?? (readyForUpload ? "submission" : "draft");
  const publicInterface: Record<string, string | string[]> = {};
  for (const key of LISTING_FIELDS) {
    if (input[key] !== undefined) publicInterface[key] = input[key];
  }
  if (logo) {
    publicInterface.logo = "./assets/logo.png";
    publicInterface.composerIcon = "./assets/logo.png";
  }
  const description = input.longDescription ?? input.shortDescription;
  const { testCases, worksheet } = buildReviewMaterials(company.apis ?? []);
  const plugin = {
    $schema: SCHEMAS.plugin, name, version,
    ...(description ? { description } : {}),
    ...(input.developerName ? { author: { name: input.developerName, ...(input.websiteURL ? { url: input.websiteURL } : {}) } } : {}),
    extensions: { "com.openai": {
      interface: publicInterface,
      review: { test_cases: testCases, ...(input.demoRecordingUrl ? { demo_recording_url: input.demoRecordingUrl } : {}) },
      ...(input.releaseNotes ? { publication: { release_notes: input.releaseNotes } } : {}),
    } },
  };
  const mcp = { $schema: SCHEMAS.mcp, mcpServers: { [slug]: {
    type: "streamable-http", url: mcpUrl,
    ...(auth ? { extensions: { "com.openai": { auth } } } : {}),
  } } };
  const schemas = checkOpenAiPackageSchemas(plugin, mcp);
  const report = {
    status: readyForUpload ? "package_prepared" : "incomplete", exportMode: mode,
    readyForUpload, submissionReadiness: "requires_external_verification",
    packageName: name, version, ...(input.developerName ? { publisher: input.developerName } : {}), mcpUrl,
    validationScope: "Local listing requirements, PNG decoding, credential-free manifest configuration and bundled schema checks. No endpoint, account, legal page, review material or OpenAI portal was contacted.",
    packageChecks: { listing: missingFields.length ? "incomplete" : "passed", assets: logo ? "passed" : "missing",
      publishingRights: input.publishingRightsConfirmed ? "customer_confirmed" : "not_confirmed", schemas },
    authStatus, ...(auth ? { declaredMcpAuth: auth } : {}),
    runtimeTested: false, authTested: false, portalTested: false, reviewApproved: false,
    blockers, warnings: authStatus.warnings, missingFields, missingAssets,
    externalChecks: reviewChecks(input, testCases, auth?.type), sources: SOURCES,
  };
  const readme = [
    `# ${name} ${version}`, "",
    `Generated by SoftTech AI. Publisher: ${input.developerName ?? "not supplied"}. The publisher submits this plugin from their own OpenAI account.`, "",
    readyForUpload ? "The local package checks are complete for the OpenAI upload flow. An upload creates a draft in OpenAI; it does not submit or publish it." : "This working copy is incomplete. Address the blockers in validation-report.json and export a submission package before uploading.", "",
    "## Contents", "- plugin.json: the customer’s listing, editable starter review cases, and any supplied video and release notes.",
    "- mcp.json: the registered MCP endpoint and its resolved client authentication declaration, if available.",
    ...(logo ? ["- assets/logo.png: your normalized listing logo and composer icon."] : []),
    "- validation-report.json: local checks, source of the authentication declaration, blockers and outstanding external checks.",
    "- REVIEW_CASES.md: a worksheet for five positive and three negative cases. Suggestions are not imported as completed or tested cases.",
    "- SUBMISSION_GUIDE.md: how to upload, verify the domain, scan tools, prepare evidence, submit for review, and publish after approval.", "",
    "SoftTech AI has not tested the deployed server or uploaded this release to OpenAI. Never add backend API credentials or reviewer passwords to this archive.", "",
  ].join("\n");
  const json = (value: unknown) => strToU8(`${JSON.stringify(value, null, 2)}\n`);
  const files: Record<string, Uint8Array> = {
    "plugin.json": json(plugin), "mcp.json": json(mcp), "README.md": strToU8(readme),
    "SUBMISSION_GUIDE.md": strToU8(buildSubmissionGuide()), "REVIEW_CASES.md": strToU8(worksheet),
    "validation-report.json": json(report),
  };
  if (logo) files["assets/logo.png"] = logo;
  // ZIP timestamps use local calendar fields, not a UTC instant.
  const zip = Buffer.from(zipSync(files, { level: 6, mtime: new Date(2000, 0, 1, 0, 0, 0) }));
  return { filename: `${name}-${version}-openai-${mode}.zip`, zip, report };
}
