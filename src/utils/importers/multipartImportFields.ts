import type { ApiFieldRow } from "../mcp/apiFieldRows";

const MAX_FILE_FIELDS = 4;
const MAX_TOTAL_FILE_BYTES = 10_000_000;
const DEFAULT_FILE_BYTES = 5_000_000;
const unsupportedKeySegments = new Set(["__proto__", "constructor", "prototype"]);

type ScalarType = "string" | "number" | "boolean";
type Scalar = string | number | boolean;
type Part = { key: string; required?: boolean };
type MultipartRow = Part & (
  | { type: "file"; isDynamic: true; maxFileBytes?: number }
  | { type: ScalarType; isDynamic: boolean; value?: Scalar }
);

export function hasImportPlaceholder(value: string): boolean {
  return /\{\{[^}]+\}\}|\$\{[^}]+\}/.test(value);
}

export function isMultipartScalar(value: unknown): value is Scalar {
  return typeof value === "string" || typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value));
}

export function multipartScalarType(type: unknown): ScalarType | undefined {
  if (type === "integer") return "number";
  if (type === "string" || type === "number" || type === "boolean") return type;
}

export function assertMultipartMethod(method: string): void {
  if (!["POST", "PUT", "PATCH"].includes(method)) {
    throw new Error("Use POST, PUT or PATCH for a multipart body.");
  }
}

// Multipart keys are literal part names, not JSON property paths. Do not silently rename one.
export function normalizeMultipartRows(input: unknown, warn?: (message: string) => void): MultipartRow[] {
  if (typeof input === "string") {
    try { input = JSON.parse(input); } catch { throw new Error("Provide multipart fields as a JSON array of named scalar or single-file rows."); }
  }
  if (!Array.isArray(input) || !input.length) throw new Error("Declare at least one named multipart field row.");
  const seen = new Set<string>();
  let files = 0;
  let combinedCeilings = 0;
  const rows = input.map((row: Partial<ApiFieldRow> | null): MultipartRow => {
    const key = row?.key;
    if (!row || typeof key !== "string" || key.length > 128 || key !== key.trim() ||
      !/^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+|\[[a-zA-Z0-9_.-]*\])*$/.test(key) ||
      key.split(/[.\[\]]/).some((part) => unsupportedKeySegments.has(part))) {
      throw new Error("Unsupported multipart part name. Use at most 128 characters in a safe name without spaces.");
    }
    if (seen.has(key)) throw new Error(`Repeated multipart part "${key}". Give each part a unique name instead of repeating it.`);
    seen.add(key);

    const { type, required, value, isDynamic } = row;
    const part: Part = { key, ...(typeof required === "boolean" ? { required } : {}) };
    if (type === "array" || row.multiple === true || row.items !== undefined || Array.isArray(value) || (Array.isArray(row.src) && row.src.length > 1)) {
      throw new Error(`Multipart arrays or multiple values for "${key}" are not supported. Use a separate name for each scalar or single file.`);
    }
    if (type === "file") {
      const src = row.src;
      if (src != null && typeof src !== "string" && !(Array.isArray(src) && src.every((name) => typeof name === "string"))) {
        throw new Error(`Unsupported structured file source for "${key}". Declare a single file, or leave its source empty.`);
      }
      if (++files > MAX_FILE_FIELDS) throw new Error(`Use at most ${MAX_FILE_FIELDS} named file fields per multipart body.`);
      const limit = row.maxFileBytes === undefined ? DEFAULT_FILE_BYTES : row.maxFileBytes;
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_TOTAL_FILE_BYTES) {
        throw new Error(`Set maxFileBytes for "${key}" to a whole number from 1 to ${MAX_TOTAL_FILE_BYTES} bytes.`);
      }
      // These are independent ceilings; the combined limit applies to actual runtime file bytes.
      // Allowlist metadata so a source filename, value, path or file contents can never be saved.
      combinedCeilings += limit;
      return { ...part, type, isDynamic: true, maxFileBytes: limit };
    }
    if ((type !== "string" && type !== "number" && type !== "boolean") || (value !== undefined && !isMultipartScalar(value))) {
      throw new Error(`Unsupported structured multipart part "${key}". Use a string, number, boolean or single file instead.`);
    }
    const unresolved = typeof value === "string" && hasImportPlaceholder(value);
    return {
      ...part, type, isDynamic: unresolved || value === undefined || isDynamic !== false,
      ...(!unresolved && value !== undefined ? { value } : {}),
    };
  });
  if (combinedCeilings > MAX_TOTAL_FILE_BYTES) {
    warn?.(`Individual file limits do not increase the ${MAX_TOTAL_FILE_BYTES}-byte total. Select smaller files when uploading them together.`);
  }
  return rows;
}

export function isStructuredPartMediaType(value: unknown): boolean {
  return typeof value === "string" && /[/+](?:json|xml)(?:[;,\s]|$)|multipart\/|application\/x-www-form-urlencoded/i.test(value);
}

export function isMultipartFramingHeader(key: string): boolean {
  return /^(content-type|content-length)$/i.test(key.trim());
}

export function addMultipartPathFields(pathname: string, params: ApiFieldRow[]): ApiFieldRow[] {
  const pathKeys = new Set<string>();
  const literalPath = pathname.replace(/\{([a-zA-Z0-9_-]+)\}|\/:([a-zA-Z0-9_-]+)(?=\/|$)/g, (_, braced, colon) => {
    pathKeys.add(braced || colon);
    return "";
  });
  if (/[{}]/.test(literalPath)) throw new Error("Use named path parameters such as {id} for multipart endpoints.");
  if (Array.from(pathKeys).some((key) => unsupportedKeySegments.has(key))) throw new Error("Use a safe multipart path parameter name such as {id}.");
  if (params.some((row) => pathKeys.has(row.key) && row.location !== "path")) {
    throw new Error("A multipart path and query parameter cannot share the same name.");
  }
  return [
    ...params.filter((row) => !pathKeys.has(row.key)),
    // Path placeholders must be filled at runtime, never from an example record ID.
    ...Array.from(pathKeys, (key) => ({ key, type: "string", isDynamic: true, required: true, location: "path" })),
  ];
}
