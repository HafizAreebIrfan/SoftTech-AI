export interface ApiFieldRow {
  key: string;
  value?: unknown;
  isDynamic?: boolean;
  type?: string;
  required?: boolean;
  maxFileBytes?: number;
  description?: string;
  location?: string;
  [key: string]: unknown;
}

export function parseApiFields(input: unknown, dynamic = true): ApiFieldRow[] {
  if (input === undefined || input === null || input === "") return [];
  if (typeof input === "string") return parseApiFields(JSON.parse(input), dynamic);
  if (Array.isArray(input)) return input.flatMap((entry) => parseApiFields(entry, dynamic));
  if (typeof input !== "object") throw new Error("Fields must be a JSON object or an array of field rows.");
  const value = input as Record<string, unknown>;
  if (typeof value.key === "string" || typeof value.name === "string") {
    return [{ ...value, key: String(value.key ?? value.name), isDynamic: value.isDynamic === undefined ? dynamic : Boolean(value.isDynamic) }];
  }
  return Object.entries(value).map(([key, entry]) => ({ key, value: entry, isDynamic: dynamic }));
}

export function displayFieldValue(value: unknown) {
  return value === undefined ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
}

export function endpointPathParameterNames(pathname: string): Set<string> {
  const path = pathname.replace(/%7B/gi, "{").replace(/%7D/gi, "}");
  return new Set(Array.from(path.matchAll(/\{([a-zA-Z0-9_-]+)\}|\/:([a-zA-Z0-9_-]+)/g), (match) => match[1] || match[2]));
}
