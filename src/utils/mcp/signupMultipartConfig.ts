import type { ApiConnection } from "../../interfaces/auth/signup.interface";
import { parseApiFields, type ApiFieldRow } from "./apiFieldRows";

export function signupMultipartUrl(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.hash) {
    throw new Error("Enter a complete HTTPS endpoint without credentials or a fragment.");
  }
  return url;
}

export function readMultipartRows(value: string | undefined, dynamic: boolean): ApiFieldRow[] {
  if (!value?.trim()) return [];
  if (/^[\[{]/.test(value.trim())) return parseApiFields(value, dynamic).filter((row) => row.key.trim());
  return value.split(/\r?\n/).flatMap((line) => {
    const colon = line.indexOf(":");
    const key = (colon < 0 ? line : line.slice(0, colon)).trim();
    return key ? [{ key, ...(colon >= 0 && { value: line.slice(colon + 1).trim() }), isDynamic: dynamic }] : [];
  });
}

export function signupMultipartConfig(api: ApiConnection, url = signupMultipartUrl(api.apiEndpoint)) {
  if (!["POST", "PUT", "PATCH"].includes(api.apiMethod)) throw new Error("Form data requires POST, PUT or PATCH.");
  const body = readMultipartRows(api.apiRequestBody, true).map((row) => {
    const key = row.key.trim();
    if (row.type !== "file") return { ...row, key };
    const { inputName, description, required, maxFileBytes } = row;
    return { key, type: "file", isDynamic: true, required: required !== false, inputName, description, maxFileBytes };
  });
  const params = readMultipartRows(api.apiQueryParams, true).map((row) => ({ ...row, key: row.key.trim() }));
  for (const match of url.pathname.replace(/%7B/gi, "{").replace(/%7D/gi, "}").matchAll(/\{([a-zA-Z0-9_-]+)\}|\/:([a-zA-Z0-9_-]+)/g)) {
    const key = match[1] || match[2];
    if (!params.some((row) => row.key.trim().replace(/^[{:]|[}]$/g, "") === key)) {
      params.push({ key, type: "string", isDynamic: true, required: true, location: "path" });
    }
  }
  return { bodyMode: "multipart" as const, baseUrl: url.origin, endpoint: url.pathname + url.search, body, params,
    headers: readMultipartRows(api.apiHeaders, false).map((row) => ({ ...row, key: row.key.trim(), isDynamic: false })) };
}
