import { randomUUID } from "node:crypto";
import { ICompanyRepository } from "../../../domain/interface/companyregisterrepository";
import { applySavedBodyConfig, previousRequestConfig, savedBodyRows } from "./companyapidetails";
import { resolveApiUiPreferences } from "../../../domain/utils/apiUiPreferences";
import { isMultipartFileType, MultipartApiConfigError } from "../../../domain/utils/multipartApiConfig";

export class ApiManagementError extends Error {
  constructor(message: string, public status = 422) { super(message); }
}
const allowedFields = new Set(["name", "method", "baseUrl", "endpoint", "authType", "authHeader", "apiKey", "bearerToken", "oauth", "requiresAuth", "params", "headers", "body", "bodyMode", "mcpDescription", "sampleResponse", "isWidgetEnabled", "isMapViewEnabled", "uiConfig", "clearCredentials", "audience", "platformType", "isCheckout", "webCheckoutUrl", "mobileDeepLinkUrl", "isRealtimeApi", "streamUrl"]);
const authTypes: Record<string, string> = { "noauth": "NONE", "none": "NONE", "apikey": "API Key", "bearer": "Bearer Token", "bearertoken": "Bearer Token", "basic": "Basic Auth", "basicauth": "Basic Auth", "oauth": "OAuth 2.0", "oauth2.0": "OAuth 2.0", "oauth2": "OAuth 2.0", "useroauth": "oauth_user", "oauthuser": "oauth_user" };
const text = (value: unknown, label: string, max = 2000) => {
  if (typeof value !== "string" || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw new ApiManagementError(`${label} is invalid.`);
  return value.trim();
};
const url = (value: string, label: string) => {
  let parsed: URL;
  try { parsed = new URL(value); } catch { throw new ApiManagementError(`${label} must be an HTTP(S) URL.`); }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password || parsed.hash) throw new ApiManagementError(`${label} must be an HTTP(S) URL without credentials or a fragment.`);
  return parsed;
};
const normalizeRows = (input: unknown, previous: unknown, label: string): any[] => {
  if (!Array.isArray(input) || input.length > 150) throw new ApiManagementError(`${label} must contain at most 150 fields.`);
  const old = Array.isArray(previous) ? previous.flatMap((entry) => {
    if (typeof entry === "string") { try { const parsed = JSON.parse(entry); return Array.isArray(parsed) ? parsed : Object.entries(parsed).map(([key, value]) => ({ key, value })); } catch { return []; } }
    return entry;
  }) : [];
  const seen = new Set<string>();
  return input.map((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new ApiManagementError(`${label} contains an invalid field.`);
    const key = text(entry.key ?? entry.name, `${label} field name`, 200);
    const matchKey = label === "Headers" ? key.toLowerCase() : key;
    if (!key || key.split(".").some((part: string) => ["__proto__", "constructor", "prototype"].includes(part)) || seen.has(matchKey)) throw new ApiManagementError(`${label} field names must be nonempty and unique.`);
    seen.add(matchKey);
    if (isMultipartFileType(entry.type)) throw new ApiManagementError(`File fields are only supported in multipart Body, not ${label}.`);
    const prior = old.find((row: any) => !isMultipartFileType(row?.type) && (label === "Headers" ? String(row?.key || row?.name || "").toLowerCase() : String(row?.key || row?.name || "")) === matchKey);
    const value = entry.value === undefined ? prior?.value : entry.value;
    if (value === undefined && entry.isDynamic === false) throw new ApiManagementError(`Enter a value for ${key}, or remove the field.`);
    if (value !== undefined && JSON.stringify(value).length > 16000) throw new ApiManagementError(`${key} is too large.`);
    if (entry.defaultValue !== undefined && JSON.stringify(entry.defaultValue).length > 16000) throw new ApiManagementError(`${key} default is too large.`);
    return {
      ...(prior || {}), key,
      ...(value !== undefined ? { value } : {}),
      ...(entry.defaultValue !== undefined ? { defaultValue: entry.defaultValue } : {}),
      isDynamic: label === "Headers" ? false : entry.isDynamic !== false,
      ...(typeof entry.type === "string" ? { type: text(entry.type, "Field type", 30) } : {}),
      ...(typeof entry.description === "string" ? { description: text(entry.description, "Field description", 1000) } : {}),
      ...(typeof entry.required === "boolean" ? { required: entry.required } : {}),
      ...(typeof entry.location === "string" ? { location: text(entry.location, "Field location", 30) } : {}),
      ...Object.fromEntries(["inputName", "recordPath", "uiRole", "editFormat"].filter((name) => entry[name] !== undefined).map((name) => [name, text(entry[name], `${key} ${name}`, 200)])),
      ...Object.fromEntries(["options", "enum", "inputSchema"].filter((name) => entry[name] !== undefined).map((name) => {
        const data = entry[name];
        if (data === null) return [name, null];
        if ((name === "inputSchema" ? typeof data !== "object" || Array.isArray(data) : !Array.isArray(data)) || JSON.stringify(data).length > 16000) throw new ApiManagementError(`${key} ${name} is invalid or too large.`);
        return [name, data];
      })),
    };
  });
};

const buildApi = (saved: any, changes: any, isNew: boolean, allowIncompleteAuth: boolean): any => {
  if (!changes || typeof changes !== "object" || Array.isArray(changes) || Object.keys(changes).some((key) => !allowedFields.has(key))) throw new ApiManagementError("The API changes contain unsupported fields.");
  const display: any = resolveApiUiPreferences(changes, saved);
  if (changes.mcpDescription !== undefined) display.mcpDescription = text(changes.mcpDescription, "mcpDescription", 8000);
  if (changes.sampleResponse !== undefined) {
    if (JSON.stringify(changes.sampleResponse).length > 250000) throw new ApiManagementError("Sample response is too large.");
    display.sampleResponse = changes.sampleResponse;
    if (Object.hasOwn(saved, "sampleresponse")) display.sampleresponse = changes.sampleResponse;
  }
  if (!isNew && Object.keys(changes).every((key) => ["isWidgetEnabled", "isMapViewEnabled", "uiConfig", "mcpDescription", "sampleResponse"].includes(key))) return { ...saved, ...display };
  const previous = (isNew ? undefined : previousRequestConfig(saved, changes)) || {};
  const next: any = { ...previous };
  if (changes.bodyMode !== undefined) next.bodyMode = changes.bodyMode;
  for (const key of ["name", "method", "baseUrl", "endpoint", "authHeader"] as const) if (changes[key] !== undefined) next[key] = text(changes[key], key);
  if (!next.name || !next.baseUrl || !next.endpoint) throw new ApiManagementError("API name, base URL and endpoint are required.");
  const base = url(next.baseUrl, "Base URL");
  if (!isNew && changes.baseUrl && previous.baseUrl && base.origin !== new URL(previous.baseUrl).origin) {
    const hasStoredCredential = previous.apiKey || previous.bearerToken || previous.oauth?.clientSecret || previous.oauthClientSecret || (previous.headers || []).some((header: any) => /(authorization|auth|token|api[-_ ]?key|secret|credential|cookie)/i.test(String(header?.key || header?.name || "")));
    if (hasStoredCredential && !changes.clearCredentials) throw new ApiManagementError("Remove existing credentials explicitly before changing the API host, then supply credentials for the new host.");
  }
  if (base.search) throw new ApiManagementError("Keep query fields in Parameters, not the base URL.");
  if (!next.endpoint.startsWith("/") || next.endpoint.startsWith("//") || next.endpoint.includes("#")) throw new ApiManagementError("Endpoint must be a relative path starting with /.");
  next.method = String(next.method || "GET").toUpperCase();
  if (!["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].includes(next.method)) throw new ApiManagementError("Unsupported HTTP method.");
  if (changes.authType !== undefined) {
    const key = text(changes.authType, "Authentication type", 50).toLowerCase().replace(/[\s_-]/g, "");
    if (!authTypes[key]) throw new ApiManagementError("Unsupported authentication type.");
    next.authType = authTypes[key];
  }
  if (changes.clearCredentials === true) {
    for (const key of ["apiKey", "apiKeyVal", "bearerToken", "oauthClientSecret", "basicPassword", "apiCredentials"]) delete next[key];
    if (next.oauth) { next.oauth = { ...next.oauth }; delete next.oauth.clientSecret; }
    next.headers = (next.headers || []).filter((header: any) => !/(authorization|auth|token|api[-_ ]?key|secret|credential|cookie)/i.test(String(header?.key || header?.name || "")));
  }
  for (const key of ["apiKey", "bearerToken"] as const) if (changes[key] !== undefined) {
    const secret = text(changes[key], key, 16000);
    if (secret) next[key] = secret;
  }
  if (changes.oauth !== undefined) {
    const oauth = changes.oauth;
    if (!oauth || typeof oauth !== "object" || Array.isArray(oauth) || Object.keys(oauth).some((key) => !["authorizationUrl", "tokenUrl", "clientId", "clientSecret", "scopes", "flow"].includes(key))) throw new ApiManagementError("Invalid OAuth configuration.");
    const oldOauth = next.oauth || {};
    const replacement = typeof oauth.clientSecret === "string" && oauth.clientSecret.trim();
    const savedOAuth = saved.oauth || {};
    const changedIdentity = ["clientId", "tokenUrl", "authorizationUrl"].some((key) => oauth[key] !== undefined && oauth[key] !== savedOAuth[key]);
    if (changedIdentity && (savedOAuth.clientSecret || saved.oauthClientSecret) && !replacement && !changes.clearCredentials) throw new ApiManagementError("Changing the OAuth client or issuer requires a replacement secret or explicit credential removal.");
    next.oauth = { ...oldOauth };
    for (const key of ["authorizationUrl", "tokenUrl", "clientId", "flow"] as const) if (oauth[key] !== undefined) {
      const value = text(oauth[key], `OAuth ${key}`);
      if (value && (key === "authorizationUrl" || key === "tokenUrl")) url(value, `OAuth ${key}`);
      next.oauth[key] = value;
    }
    if (replacement) {
      next.oauth.clientSecret = text(oauth.clientSecret, "OAuth secret", 16000);
      delete next.oauthClientSecret;
    }
    if (oauth.scopes !== undefined) {
      if (!Array.isArray(oauth.scopes) || oauth.scopes.length > 50) throw new ApiManagementError("OAuth scopes must be an array.");
      next.oauth.scopes = oauth.scopes.map((scope: unknown) => text(scope, "Scope", 200));
    }
  }
  for (const [field, label, legacy] of [["params", "Parameters", "apiQueryParams"], ["headers", "Headers", "apiHeaders"]] as const) if (changes[field] !== undefined) {
    next[field] = normalizeRows(changes[field], next[field], label);
    delete next[legacy];
  }
  if (changes.body !== undefined || changes.bodyMode !== undefined) next.body = savedBodyRows(previous, changes, (rows, old) => normalizeRows(rows, old, "Body"));
  if (changes.requiresAuth !== undefined) next.requiresAuth = changes.requiresAuth === true;
  if (changes.audience !== undefined) {
    if (!["admin", "customer"].includes(changes.audience)) throw new ApiManagementError("Choose a valid API audience.");
    next.audience = changes.audience;
  }
  if (changes.platformType !== undefined) {
    if (!["web", "mobile", "both"].includes(changes.platformType)) throw new ApiManagementError("Choose a valid API platform.");
    next.platformType = changes.platformType;
  }
  for (const key of ["isCheckout", "isRealtimeApi"] as const) if (changes[key] !== undefined) {
    if (typeof changes[key] !== "boolean") throw new ApiManagementError(`${key} must be a boolean.`);
    next[key] = changes[key];
  }
  for (const key of ["webCheckoutUrl", "mobileDeepLinkUrl", "streamUrl"] as const) if (changes[key] !== undefined) {
    const value = text(changes[key], key);
    if (value) {
      let parsed: URL;
      try { parsed = new URL(value); } catch { throw new ApiManagementError(`${key} must be a valid URL.`); }
      const protocols = key === "streamUrl" ? ["http:", "https:", "ws:", "wss:"] : key === "mobileDeepLinkUrl" ? undefined : ["http:", "https:"];
      if (parsed.username || parsed.password || (protocols && !protocols.includes(parsed.protocol)) || ["javascript:", "data:", "file:"].includes(parsed.protocol)) throw new ApiManagementError(`${key} is not a supported URL.`);
    }
    next[key] = value;
  }
  Object.assign(next, display);
  applySavedBodyConfig(next, isNew ? undefined : saved, ["body", "bodyMode", "params", "headers", "endpoint"].some((field) => changes[field] !== undefined));
  for (const field of ["name", "endpoint", "method"]) {
    const legacy = { name: "apiName", endpoint: "apiEndpoint", method: "apiMethod" }[field];
    if (changes[field] !== undefined && legacy in next) next[legacy] = next[field];
  }
  if (isNew && !allowIncompleteAuth) {
    if (next.authType === "API Key" && !next.apiKey) throw new ApiManagementError("An API key is required for this new API.");
    if (next.authType === "Bearer Token" && !next.bearerToken) throw new ApiManagementError("A bearer token is required for this new API.");
    if (next.authType === "Basic Auth" && !(next.headers || []).some((header: any) => /^authorization$/i.test(header.key) && /^Basic\s+\S+$/i.test(String(header.value)))) throw new ApiManagementError("Configure Basic credentials for this new API.");
    if (["OAuth 2.0", "oauth_user"].includes(next.authType) && (!next.oauth?.tokenUrl || !next.oauth?.clientId || (next.authType === "oauth_user" && !next.oauth.authorizationUrl))) throw new ApiManagementError("Complete the OAuth endpoints and client ID for this new API.");
  }
  return next;
};

const configureApi = (saved: any, changes: any, isNew: boolean, allowIncompleteAuth = false) => {
  try { return buildApi(saved, changes, isNew, allowIncompleteAuth); }
  catch (error) {
    if (error instanceof MultipartApiConfigError) throw new ApiManagementError(error.message);
    throw error;
  }
};

const withNewIdentity = (api: any, apis: any[]) => {
  const baseName = `call_${api.name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "api"}`;
  const names = new Set(apis.map((existing) => existing.mcpToolName));
  let name = baseName; let suffix = 2;
  while (names.has(name)) name = `${baseName}_${suffix++}`;
  return { ...api, id: randomUUID(), mcpToolName: name, mcpResourceUri: "ui://generic/widgets.html" };
};
const endpointIdentity = (api: any) => {
  try {
    const url = new URL(`${String(api.baseUrl || "").replace(/\/$/, "")}${String(api.endpoint || "")}`);
    return `${String(api.method || "GET").toUpperCase()}:${url.origin}${decodeURIComponent(url.pathname).replace(/\/$/, "")}`;
  } catch { return undefined; }
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function updateDisplayPreferences(apis: any[], updates: unknown) {
  if (!Array.isArray(updates) || updates.length === 0 || updates.length > 200) {
    throw new ApiManagementError("Select between 1 and 200 display edits to save.");
  }
  const seen = new Set<number>();
  let changed = false;
  for (const update of updates) {
    if (!isObject(update) || Object.keys(update).some((key) => !["apiId", "mcpToolName", "isWidgetEnabled", "isMapViewEnabled"].includes(key))) {
      throw new ApiManagementError("Display updates accept only an API identity and its widget and map settings.");
    }
    const { apiId, mcpToolName, isWidgetEnabled, isMapViewEnabled } = update;
    const identity = apiId ?? mcpToolName;
    if (Object.hasOwn(update, "apiId") === Object.hasOwn(update, "mcpToolName") ||
        typeof identity !== "string" || !identity || identity.length > 200 || identity !== identity.trim() ||
        (Object.hasOwn(update, "isWidgetEnabled") && typeof isWidgetEnabled !== "boolean") ||
        (Object.hasOwn(update, "isMapViewEnabled") && typeof isMapViewEnabled !== "boolean") ||
        (isWidgetEnabled === undefined && isMapViewEnabled === undefined)) {
      throw new ApiManagementError("Provide one exact API identity and at least one display setting.");
    }
    const matches = apis.flatMap((api, index) => (apiId !== undefined
      ? String(api.id || api._id || "") === apiId : api.mcpToolName === mcpToolName) ? [index] : []);
    if (matches.length !== 1) throw new ApiManagementError("An API could not be uniquely identified. Refresh the workspace and try again.", 409);
    const index = matches[0];
    if (seen.has(index)) throw new ApiManagementError("Each API can appear only once in a display update.");
    seen.add(index);
    const api = apis[index];
    if (api.bodyMode === "multipart") throw new ApiManagementError("Form-data tools do not support display preferences.");
    const flags = resolveApiUiPreferences({
      ...(typeof isWidgetEnabled === "boolean" && { isWidgetEnabled }),
      ...(typeof isMapViewEnabled === "boolean" && { isMapViewEnabled }),
    }, api);
    if (flags.isWidgetEnabled !== api.isWidgetEnabled || flags.isMapViewEnabled !== api.isMapViewEnabled ||
        flags.uiConfig.uiEnabled !== api.uiConfig?.uiEnabled || flags.uiConfig.mapEnabled !== api.uiConfig?.mapEnabled ||
        flags.uiConfig.uiType !== api.uiConfig?.uiType) {
      apis[index] = { ...api, ...flags };
      changed = true;
    }
  }
  return changed;
}

const bulkAuthFields = new Set(["authType", "authHeader", "apiKey", "bearerToken", "oauth", "requiresAuth", "headers", "clearCredentials"]);

function updateBulkAuthentication(apis: any[], targets: any, authChanges: any): boolean {
  if (!Array.isArray(targets) || targets.length === 0 || targets.length > 200) {
    throw new ApiManagementError("Select at least one API to update authentication.");
  }
  if (!isObject(authChanges) || Object.keys(authChanges).length === 0 || Object.keys(authChanges).some((key) => !bulkAuthFields.has(key))) {
    throw new ApiManagementError("Bulk authentication updates accept only authentication settings.");
  }
  const seen = new Set<number>();
  for (const target of targets) {
    if (!isObject(target)) throw new ApiManagementError("Invalid API target.");
    const { apiId, mcpToolName } = target;
    const identity = apiId ?? mcpToolName;
    if (Object.hasOwn(target, "apiId") === Object.hasOwn(target, "mcpToolName") ||
        typeof identity !== "string" || !identity || identity.length > 200 || identity !== identity.trim()) {
      throw new ApiManagementError("Provide one exact API identity for each selected API.");
    }
    const matches = apis.flatMap((api, index) => (apiId !== undefined
      ? String(api.id || api._id || "") === apiId : api.mcpToolName === mcpToolName) ? [index] : []);
    if (matches.length !== 1) throw new ApiManagementError("An API could not be uniquely identified. Refresh the workspace and try again.", 409);
    const index = matches[0];
    if (seen.has(index)) throw new ApiManagementError("Each API can appear only once in a bulk authentication update.");
    seen.add(index);
    apis[index] = configureApi(apis[index], authChanges, false);
  }
  return seen.size > 0;
}

export async function manageCompanyApi(repository: ICompanyRepository, companyId: string, input: any) {
  if (!isObject(input) || typeof input.action !== "string" || !["create", "update", "delete", "import", "update-display", "update-auth"].includes(input.action)) throw new ApiManagementError("Choose create, update, delete, import, update-display or update-auth.");
  const value = input.expectedUpdatedAt;
  const expected = typeof value === "string" ? new Date(value) : value instanceof Date && input.action !== "update-display" ? value : null;
  if (!expected || !Number.isFinite(expected.getTime())) throw new ApiManagementError("Refresh the company record before saving.", 409);
  const company = await repository.findById(companyId);
  if (!company) throw new ApiManagementError("Company not found.", 404);
  if (!company.updatedAt || new Date(company.updatedAt).getTime() !== expected.getTime()) throw new ApiManagementError("The company configuration changed. Refresh before applying this edit.", 409);
  const apis = [...(company.apis || [])] as any[];
  if (input.action === "update-display") {
    if (Object.keys(input).some((key) => !["action", "expectedUpdatedAt", "updates"].includes(key))) {
      throw new ApiManagementError("Display saves accept only a revision and a list of display edits.");
    }
    if (!updateDisplayPreferences(apis, input.updates)) return company;
  } else if (input.action === "update-auth") {
    if (Object.keys(input).some((key) => !["action", "expectedUpdatedAt", "targets", "authChanges"].includes(key))) {
      throw new ApiManagementError("Bulk authentication saves accept only a revision, target APIs, and authentication changes.");
    }
    if (!updateBulkAuthentication(apis, input.targets, input.authChanges)) return company;
  } else if (input.action === "import") {
    if (Object.keys(input).some((key) => !["action", "expectedUpdatedAt", "apis"].includes(key)) || !Array.isArray(input.apis) || input.apis.length === 0 || input.apis.length > 200) throw new ApiManagementError("Select between 1 and 200 APIs to append. Replacement is not supported.");
    if (apis.length + input.apis.length > 200) throw new ApiManagementError("This import exceeds the workspace's 200 API configuration limit.");
    const endpoints = new Set(apis.map(endpointIdentity).filter(Boolean));
    for (const changes of input.apis) {
      const configured = configureApi({}, changes, true, true);
      const identity = endpointIdentity(configured);
      if (!identity || endpoints.has(identity)) throw new ApiManagementError("A selected endpoint already exists. Review the selection before importing.");
      endpoints.add(identity);
      apis.push(withNewIdentity(configured, apis));
    }
  } else {
    const matches = input.action === "create" ? [] : apis.map((api, index) => ({ api, index })).filter(({ api }) => input.apiId ? String(api.id || api._id || "") === String(input.apiId) : input.mcpToolName && api.mcpToolName === input.mcpToolName);
    if (input.action !== "create" && matches.length !== 1) throw new ApiManagementError("The API could not be uniquely identified. Refresh and try again.", 404);
    const index = matches[0]?.index ?? apis.length;
    if (input.action === "delete") apis.splice(index, 1);
    else {
      if (input.action === "create" && apis.length >= 200) throw new ApiManagementError("This workspace has reached the 200 API configuration limit.");
      const configured = configureApi(matches[0]?.api || {}, input.changes, input.action === "create");
      if (input.action === "create") apis.push(withNewIdentity(configured, apis));
      else apis[index] = configured;
    }
  }
  if (!repository.updateApisIfCurrent) throw new ApiManagementError("Conditional API saving is unavailable.", 503);
  const updated = await repository.updateApisIfCurrent(companyId, expected, apis);
  if (!updated) throw new ApiManagementError("The company configuration changed. Refresh before applying this edit.", 409);
  return updated;
}
