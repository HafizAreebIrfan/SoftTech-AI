import type {
  OpenAiExportMode,
  OpenAiPackagePreview,
  OpenAiPluginInput,
} from "../../../adapters/api/integrationApiAdapter";
import type {
  OpenAiFieldErrors,
  OpenAiFormField,
  OpenAiFormValues,
  OpenAiTextFieldKey,
} from "../../../types/mcpConnections.types";

export const fieldLabels = {
  displayName: "Product display name",
  developerName: "Publisher name",
  shortDescription: "Short description",
  longDescription: "Long description",
  category: "Category",
  websiteURL: "Website URL",
  supportURL: "Support URL",
  privacyPolicyURL: "Privacy policy URL",
  termsOfServiceURL: "Terms of service URL",
  logoPng: "Logo PNG",
  name: "Package name",
  version: "Version",
  demoRecordingUrl: "Demo recording URL",
  releaseNotes: "Release notes",
  publishingRightsConfirmed: "Publishing rights",
} as const satisfies Record<OpenAiFormField, string>;

export const publicLinks = [
  "websiteURL",
  "supportURL",
  "privacyPolicyURL",
  "termsOfServiceURL",
] as const;
const requiredFields = new Set<OpenAiFormField>([
  "displayName",
  "developerName",
  "shortDescription",
  "longDescription",
  "category",
  ...publicLinks,
  "logoPng",
  "publishingRightsConfirmed",
]);
export const requiredForSubmission = (field: OpenAiFormField) =>
  requiredFields.has(field);
export const affectsPublishingRights = (field: OpenAiFormField) =>
  [
    "name",
    "displayName",
    "developerName",
    "logoPng",
    "demoRecordingUrl",
    ...publicLinks,
  ].some((key) => key === field);
export const fieldId = (field: OpenAiFormField) =>
  field === "logoPng" ? "openai-logo-png" : `openai-export-${field}`;

const maximums = {
  name: 64,
  version: 64,
  displayName: 30,
  developerName: 80,
  shortDescription: 30,
  longDescription: 4000,
  websiteURL: 1024,
  supportURL: 1024,
  privacyPolicyURL: 1024,
  termsOfServiceURL: 1024,
  demoRecordingUrl: 2048,
  releaseNotes: 4000,
} satisfies Record<OpenAiTextFieldKey, number>;
export function suggestListingDescriptions(
  apis: ReadonlyArray<{ mcpToolName?: string; bodyMode?: string }>,
): Pick<OpenAiPluginInput, "shortDescription" | "longDescription"> | undefined {
  const labels = new Set<string>();
  for (const api of apis) {
    const id = api.mcpToolName;
    if (
      api.bodyMode === "multipart" ||
      typeof id !== "string" ||
      !/^[a-z][a-z0-9_-]{1,127}$/i.test(id)
    )
      continue;
    const label = id
      .replace(/^call[_-]/i, "")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/[_-]+/g, " ")
      .trim();
    if (label && !/^api \d+$/i.test(label))
      labels.add(label[0].toUpperCase() + label.slice(1));
    if (labels.size === 4) break;
  }
  const examples = [...labels];
  if (!examples.length) return undefined;
  const shortDescription = examples.find(
    (label) => label.length <= maximums.shortDescription,
  );
  const list = new Intl.ListFormat("en", { type: "conjunction" }).format(
    examples.map((label) => `“${label}”`),
  );
  return {
    ...(shortDescription && { shortDescription }),
    longDescription: `Available tools include ${list}.`,
  };
}

export function fieldLimit(
  field: OpenAiTextFieldKey,
  preview?: OpenAiPackagePreview,
) {
  const declared =
    field === "demoRecordingUrl" || field === "releaseNotes"
      ? preview?.requirements.reviewInputLimits?.[field]
      : preview?.requirements.finalLimits[field];
  return declared && Number.isInteger(declared) && declared > 0
    ? Math.min(maximums[field], declared)
    : maximums[field];
}

// Local syntax checks only. The server validates again; neither check contacts the URL or proves ownership.
export function publicHttpsUrl(value: string, video = false) {
  if (
    !value.startsWith("https://") ||
    /[\s\\#]/.test(value) ||
    (!video && value.includes("?"))
  )
    return false;
  const [base] = value.split("?");
  if (/%(?:2e|2f|5c)/i.test(base) || /\/(?:\.|\.\.)(?:\/|$)/.test(base))
    return false;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (url.username || url.password || !host) return false;
    if (host.startsWith("[")) {
      if (!/^\[[23][0-9a-f]{3}:/.test(host)) return false;
    } else if (
      !host.includes(".") ||
      /\.(?:localhost|local|internal|lan)$/.test(host) ||
      /^(?:0|10|127)\.|^169\.254\.|^172\.(?:1[6-9]|2\d|3[01])\.|^192\.168\.|^100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|^(?:22[4-9]|23\d|24\d|25[0-5])\./.test(
        host,
      )
    )
      return false;
    return [...url.searchParams].every(
      ([key, item]) =>
        video &&
        ["v", "t", "start"].includes(key) &&
        /^[\w-]{1,128}$/.test(item),
    );
  } catch {
    return false;
  }
}

const packageName = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const semver =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][A-Za-z0-9-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][A-Za-z0-9-]*))*)?(?:\+[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)?$/;

export function validatePackageForm(
  values: OpenAiFormValues,
  mode: OpenAiExportMode,
  preview?: OpenAiPackagePreview,
  logoError?: string,
): OpenAiFieldErrors {
  const errors: OpenAiFieldErrors = {};
  for (const field of Object.keys(maximums) as OpenAiTextFieldKey[]) {
    const value = values[field] || "";
    const limit = fieldLimit(field, preview);
    if (value.length > limit)
      errors[field] =
        `Use at most ${limit.toLocaleString("en-US")} characters; remove ${value.length - limit}.`;
    else if (!value.trim()) {
      if (mode === "submission" && requiredForSubmission(field))
        errors[field] = `Enter the ${fieldLabels[field].toLowerCase()}.`;
    } else if (field.endsWith("URL") && !publicHttpsUrl(value))
      errors[field] =
        "Use a public HTTPS page without credentials, a query string or a fragment.";
    else if (field === "demoRecordingUrl" && !publicHttpsUrl(value, true))
      errors[field] =
        "Use a public HTTPS video link. Only v, t and start query parameters are supported; omit credentials and fragments.";
    else if (field === "name" && !packageName.test(value))
      errors.name =
        "Use lowercase letters or numbers separated by single hyphens.";
    else if (field === "version" && !semver.test(value))
      errors.version = "Enter a release version such as 1.0.0.";
  }
  if (
    !values.name?.trim() &&
    preview &&
    (!packageName.test(preview.packageName) ||
      preview.packageName.length > fieldLimit("name", preview))
  ) {
    errors.name =
      "The registered identifier cannot be used as a package name. Enter a valid one; this will not rename the MCP URL.";
  }
  if (
    values.category &&
    !preview?.requirements.categories.includes(values.category)
  )
    errors.category = "Choose a supported directory category.";
  else if (!values.category && mode === "submission")
    errors.category = "Choose a category for your product.";
  if (logoError) errors.logoPng = logoError;
  else if (mode === "submission" && !values.logoPng)
    errors.logoPng = "Choose one square PNG you own or are authorized to use.";
  if (mode === "submission" && !values.publishingRightsConfirmed)
    errors.publishingRightsConfirmed =
      "Confirm your publishing rights for this identity, these links and this logo.";
  return errors;
}

export function packagePayload(
  values: OpenAiFormValues,
  mode: OpenAiExportMode,
): OpenAiPluginInput {
  const fields = Object.fromEntries(
    (Object.keys(fieldLabels) as OpenAiFormField[]).flatMap((key) => {
      const value = values[key];
      return typeof value === "string" && value.trim() !== ""
        ? [[key, value]]
        : [];
    }),
  );
  return {
    ...fields,
    mode,
    ...(mode === "submission" && values.publishingRightsConfirmed
      ? { publishingRightsConfirmed: true }
      : {}),
  };
}

export const logoHint =
  "One static square PNG, 48–1,024 pixels per side, up to 1 MiB. Used for both the listing logo and composer icon.";
export function checkLogoHeader(dataUrl: string) {
  if (!dataUrl.startsWith("data:image/png;base64,")) return false;
  try {
    // Only read the fixed-size PNG header here. The exporter fully decodes the image before accepting it.
    const header = atob(dataUrl.slice(22, 66));
    if (
      header.length < 33 ||
      !header.startsWith("\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR")
    )
      return false;
    const bytes = new DataView(
      Uint8Array.from(header, (char) => char.charCodeAt(0)).buffer,
    );
    const width = bytes.getUint32(16);
    return width === bytes.getUint32(20) && width >= 48 && width <= 1024;
  } catch {
    return false;
  }
}

export function submissionBlockers(preview: OpenAiPackagePreview): string[] {
  const reasons: string[] = [];
  if (
    preview.authStatus.status !== "deployment_configured" ||
    !["none", "oauth", "mixed"].some((type) => type === preview.authStatus.type)
  ) {
    reasons.push(
      "MCP authentication is unresolved. Ask the operator to declare the endpoint’s access model before generating a submission ZIP.",
    );
  }
  if (!publicHttpsUrl(preview.mcpUrl))
    reasons.push(
      "This MCP URL is development-only or not public HTTPS. Configure a public HTTPS endpoint before generating a submission ZIP.",
    );
  return reasons;
}
