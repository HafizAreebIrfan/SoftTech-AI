import type { ApiParam } from "../types/apiparam.types";

export const MAX_MULTIPART_FILE_BYTES = 10_000_000;
export const DEFAULT_MULTIPART_FILE_BYTES = 5_000_000;
export const MAX_MULTIPART_FILES = 4;
export const MAX_MULTIPART_TOTAL_BYTES = 10_000_000;

const MAX_FIELD_NAME_LENGTH = 128;
const MAX_BODY_FIELDS = 150;
const fieldName = /^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+|\[[a-zA-Z0-9_.-]*\])*$/;
const prototypeNames = new Set(["prototype", ...Object.getOwnPropertyNames(Object.prototype).map((key) => key.toLowerCase())]);
const internalNames = new Set(["userrawprompt", "inferredintent", "promptcontext", "platformtype", "params", "headers", "body", "bodymode", "requestbody"]);

export class MultipartApiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MultipartApiConfigError";
  }
}

export const isMultipartFileType = (type: unknown): boolean => typeof type === "string" && type.trim().toLowerCase() === "file";

export const multipartInputName = (field: Pick<ApiParam, "inputName" | "key">): string => (field.inputName || field.key).trim();

const hasPrototypeName = (name: string): boolean => name.toLowerCase().split(/[.\[\]]/).some((part) => prototypeNames.has(part));
const isReservedInput = (name: string): boolean => {
  const lower = name.toLowerCase();
  return hasPrototypeName(lower) || lower === "_meta" || lower === "_id" || internalNames.has(lower.replace(/[_-]/g, ""));
};

const safeFieldName = (value: unknown): value is string => typeof value === "string" &&
  value.length <= MAX_FIELD_NAME_LENGTH && /^[\x20-\x7e]+$/.test(value) && fieldName.test(value.trim()) && !hasPrototypeName(value.trim());

export const isSafeMultipartPartName = (value: unknown): value is string => safeFieldName(value);
export const isSafeMultipartInputName = (value: unknown): value is string => safeFieldName(value) && !isReservedInput(value.trim());

const cleanPartName = (value: unknown, row: string): string => {
  if (!isSafeMultipartPartName(value)) {
    throw new MultipartApiConfigError(`${row} needs a safe part name (up to ${MAX_FIELD_NAME_LENGTH} ASCII characters: letters, numbers, _, -, dots or brackets).`);
  }
  return value.trim();
};

// The registered executor decodes the path once before resolving it against the
// saved base URL. Check both forms so encoded separators cannot change origin.
export const decodeRelativeMultipartEndpoint = (value: unknown): string => {
  const safe = (text: string): boolean => text.startsWith("/") && !text.startsWith("//") && !/[\\#\u0000-\u001f\u007f]/.test(text);
  if (typeof value === "string" && safe(value)) {
    try {
      const decoded = decodeURIComponent(value);
      const path = decodeURIComponent(value.split("?", 1)[0]);
      if (safe(decoded) && !/[?\x20]/.test(path) && !path.split("/").some((segment) => segment === "." || segment === "..")) return decoded;
    } catch {
      // A malformed URL escape is not a valid registered endpoint.
    }
  }
  throw new MultipartApiConfigError("For multipart, enter a relative endpoint path starting with a single /, without a fragment or backslashes.");
};

// Also used to compare a saved API and an incoming onboarding row without
// relying on string prefix matching, default ports or a user-provided alias.
export const multipartApiOrigin = (value: unknown): string | undefined => {
  if (typeof value !== "string" || /[\\\u0000-\u001f\u007f]/.test(value)) return undefined;
  try {
    const url = new URL(value);
    if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password && !url.hash && !url.search) return url.origin;
  } catch {
    // An invalid base URL cannot establish a shared origin.
  }
  return undefined;
};

type Config = {
  bodyMode?: unknown;
  method?: unknown;
  baseUrl?: unknown;
  endpoint?: unknown;
  body?: unknown;
  params?: unknown;
  headers?: unknown;
  apiMethod?: unknown;
  apiEndpoint?: unknown;
  apiHeaders?: unknown;
  apiQueryParams?: unknown;
  apiRequestBody?: unknown;
  requestBody?: unknown;
};

type ConfiguredField = Record<string, unknown>;
const isObject = (value: unknown): value is ConfiguredField => value !== null && typeof value === "object" && !Array.isArray(value);
const hasFieldKey = (value: ConfiguredField): boolean => [value.key, value.name, value.inputName].some((name) => typeof name === "string");

// Some legacy query/header lists put serialized rows (or a serialized rows
// bundle in a wrapper's value) inside the array. Inspect those rows too, but
// never interpret an ordinary multipart Body string as JSON.
const configuredFields = (value: unknown, depth = 0): ConfiguredField[] => {
  if (depth > 5) return [];
  if (Array.isArray(value)) return value.flatMap((row) => configuredFields(row, depth + 1));
  if (typeof value === "string") {
    const text = value.trim();
    if (text.startsWith("[") || text.startsWith("{")) {
      try { return configuredFields(JSON.parse(text), depth + 1); } catch { /* legacy plain field */ }
    }
    return text ? [{ key: text.split(":", 1)[0] }] : [];
  }
  if (!isObject(value)) return [];
  if (!hasFieldKey(value) && !isMultipartFileType(value.type)) {
    return Object.entries(value).map(([key, field]) => isObject(field) && isMultipartFileType(field.type) ? { key, type: field.type } : { key });
  }
  let nested = value.value;
  if (typeof nested === "string" && nested.trim().startsWith("[")) {
    try { nested = JSON.parse(nested); } catch { /* not a rows bundle */ }
  }
  return Array.isArray(nested) && nested.length > 0 && nested.every((entry) => isObject(entry) && typeof entry.key === "string")
    ? [value, ...configuredFields(nested, depth + 1)]
    : [value];
};

const rejectFileFields = (value: unknown, location: string) => {
  if (configuredFields(value).some((row) => isMultipartFileType(row.type))) {
    throw new MultipartApiConfigError(`File fields are only supported in multipart Body, not ${location}.`);
  }
};

const endpointInputNames = (endpoint: string): Set<string> => {
  const names = new Set<string>();
  const queryStart = endpoint.indexOf("?");
  const path = queryStart === -1 ? endpoint : endpoint.slice(0, queryStart);
  for (const match of path.matchAll(/\{([^{}]+)\}|(?<=\/):([a-zA-Z0-9_-]+)/g)) {
    names.add((match[1] || match[2]).trim().toLowerCase());
  }
  if (queryStart !== -1) {
    for (const [key, value] of new URLSearchParams(endpoint.slice(queryStart + 1))) {
      names.add(key.trim().toLowerCase());
      const placeholder = value.match(/^\{([^{}]+)\}$/);
      if (placeholder) names.add(placeholder[1].trim().toLowerCase());
    }
  }
  return names;
};

const textMetadata = (value: unknown, row: string, label: string, max: number): string | undefined => {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) {
    throw new MultipartApiConfigError(`${row} ${label} must be text of up to ${max} characters.`);
  }
  return value.trim() || undefined;
};

const scalarValue = (value: unknown, row: string, label: string): string | number | boolean | undefined => {
  if (value === undefined) return undefined;
  if (typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) return value;
  if (typeof value === "string" && JSON.stringify(value).length <= 16_000) return value;
  throw new MultipartApiConfigError(`${row} ${label} must be short text, a finite number or a boolean (not null, an object or a list).`);
};

/** Check the original input too: legacy adapters may otherwise drop an invalid row. */
export const validateApiFileLocations = (api: Config): void => {
  if (api.bodyMode !== undefined && api.bodyMode !== "json" && api.bodyMode !== "multipart") {
    throw new MultipartApiConfigError("Body format must be Raw (JSON) or multipart form data.");
  }
  rejectFileFields(api.headers, "Headers");
  rejectFileFields(api.apiHeaders, "Headers");
  rejectFileFields(api.params, "Parameters");
  rejectFileFields(api.apiQueryParams, "Parameters");
  if (api.bodyMode !== "multipart") rejectFileFields(api.body, "Raw (JSON) Body");
  // Only the canonical body list can define multipart fields. These legacy
  // JSON representations must never become a second source of file data.
  rejectFileFields(api.requestBody, "Raw (JSON) Body");
  rejectFileFields(api.apiRequestBody, "Raw (JSON) Body");
};

/** Validate the saved request contract; actual files never belong in config. */
export const validateMultipartApiConfig = (api: Config): ApiParam[] | undefined => {
  validateApiFileLocations(api);
  if (api.bodyMode !== "multipart") return undefined;
  const method = api.method ?? api.apiMethod;
  if (typeof method !== "string" || !["POST", "PUT", "PATCH"].includes(method.trim().toUpperCase())) {
    throw new MultipartApiConfigError("Multipart Body requires POST, PUT or PATCH.");
  }
  if (api.baseUrl !== undefined && !multipartApiOrigin(api.baseUrl)) {
    throw new MultipartApiConfigError("For multipart, enter an HTTP(S) base URL without credentials, query fields or a fragment.");
  }
  const endpoint = api.endpoint ?? api.apiEndpoint;
  const occupiedInputs = new Set<string>();
  if (endpoint !== undefined) {
    const decoded = decodeRelativeMultipartEndpoint(endpoint);
    for (const name of endpointInputNames(decoded)) occupiedInputs.add(name);
    // Also cover literal, percent-encoded query parameter names.
    for (const name of endpointInputNames(endpoint as string)) occupiedInputs.add(name);
  }

  const parameterInputs = new Set<string>();
  const params = Array.isArray(api.params) ? api.params : api.apiQueryParams;
  const paramRows = configuredFields(params);
  const paramKey = (param: ConfiguredField) => String(param.key ?? param.name ?? "").replace(/^[{:]|[}]$/g, "").trim().toLowerCase();
  for (const param of paramRows) if (paramKey(param)) occupiedInputs.add(paramKey(param));
  for (const param of paramRows) {
    const key = paramKey(param);
    const alias = typeof param.inputName === "string" ? param.inputName.trim().toLowerCase() : "";
    if (param.isDynamic !== false) {
      const advertised = alias || key;
      if (advertised && !isSafeMultipartInputName(advertised)) throw new MultipartApiConfigError("A parameter uses an invalid or reserved runtime input name. Rename it or set a different inputName.");
      if (advertised && parameterInputs.has(advertised)) throw new MultipartApiConfigError("Parameters cannot share a runtime input name (ignoring case).");
      if (alias && alias !== key && occupiedInputs.has(alias)) throw new MultipartApiConfigError("A parameter inputName conflicts with an endpoint path or query field.");
      if (advertised) parameterInputs.add(advertised);
    }
    if (key) occupiedInputs.add(key);
    if (alias) occupiedInputs.add(alias);
  }

  const body = api.body === undefined ? [] : api.body;
  if (!Array.isArray(body) || body.length > MAX_BODY_FIELDS) {
    throw new MultipartApiConfigError(`Multipart Body must be an array of at most ${MAX_BODY_FIELDS} fields.`);
  }
  let files = 0;
  const partKeys = new Set<string>();
  return body.map((field: unknown, index): ApiParam => {
    const row = `Multipart Body field ${index + 1}`;
    if (!isObject(field)) throw new MultipartApiConfigError(`${row} must be a configured part.`);
    const key = cleanPartName(field.key, row);
    if (partKeys.has(key)) throw new MultipartApiConfigError(`${row} repeats an upstream part name. Use each part name only once.`);
    partKeys.add(key);

    let inputName: string | undefined;
    if (field.inputName !== undefined && !/^ *$/.test(typeof field.inputName === "string" ? field.inputName : "!")) {
      if (!isSafeMultipartInputName(field.inputName)) throw new MultipartApiConfigError(`${row} inputName is invalid or reserved. Enter a safe ASCII runtime input name.`);
      inputName = field.inputName.trim();
    }
    const alias = multipartInputName({ key, inputName });
    if (!isSafeMultipartInputName(alias)) throw new MultipartApiConfigError(`${row} needs a non-reserved runtime input name. Set an inputName to keep the upstream part name.`);
    if (occupiedInputs.has(alias.toLowerCase())) throw new MultipartApiConfigError(`${row} runtime input name conflicts with another body, parameter, path or query field (ignoring case).`);
    occupiedInputs.add(alias.toLowerCase());

    if (field.required !== undefined && typeof field.required !== "boolean") throw new MultipartApiConfigError(`${row} required must be true or false.`);
    if (field.isDynamic !== undefined && typeof field.isDynamic !== "boolean") throw new MultipartApiConfigError(`${row} runtime setting must be true or false.`);
    const description = textMetadata(field.description, row, "description", 1_000);
    const metadata = { key, ...(inputName === undefined ? {} : { inputName }), ...(description === undefined ? {} : { description }) };
    if (isMultipartFileType(field.type)) {
      if (++files > MAX_MULTIPART_FILES) throw new MultipartApiConfigError(`Multipart Body can contain at most ${MAX_MULTIPART_FILES} File fields.`);
      if (field.isDynamic === false) throw new MultipartApiConfigError(`${row} is a File and must be supplied at runtime, not configured as a static value.`);
      const maxFileBytes = field.maxFileBytes === undefined ? DEFAULT_MULTIPART_FILE_BYTES : field.maxFileBytes;
      if (typeof maxFileBytes !== "number" || !Number.isSafeInteger(maxFileBytes) || maxFileBytes < 1 || maxFileBytes > MAX_MULTIPART_FILE_BYTES) {
        throw new MultipartApiConfigError(`${row} maximum file size must be a whole number from 1 to 10,000,000 bytes.`);
      }
      // Whitelist file metadata. Do not carry values, defaults, file references,
      // options, nested schemas or any other stale request-sample data.
      return { ...metadata, type: "file", isDynamic: true, required: field.required !== false, maxFileBytes };
    }

    const type = field.type === undefined ? "string" : field.type;
    if (type !== "string" && type !== "number" && type !== "boolean") {
      throw new MultipartApiConfigError(`${row} must be a File or scalar text, number or boolean. Use Raw (JSON) for objects or lists.`);
    }
    const value = scalarValue(field.value, row, "value");
    const defaultValue = scalarValue(field.defaultValue, row, "default");
    if (field.isDynamic === false && value === undefined) throw new MultipartApiConfigError(`${row} is static. Enter a value or make it a runtime field.`);
    return {
      ...metadata,
      type,
      isDynamic: field.isDynamic !== false,
      ...(typeof field.required === "boolean" ? { required: field.required } : {}),
      ...(value === undefined ? {} : { value }),
      ...(defaultValue === undefined ? {} : { defaultValue }),
    };
  });
};
