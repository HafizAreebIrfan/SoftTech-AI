import type { ApiParam } from "../../../../domain/types/apiparam.types";
import type { IApi } from "../../../../domain/types/company.types";
import {
  DEFAULT_MULTIPART_FILE_BYTES,
  MAX_MULTIPART_TOTAL_BYTES,
  multipartInputName,
} from "../../../../domain/utils/multipartApiConfig";
import { downloadOpenAiFile } from "./openAiFileDownload";
import {
  getRequestUploadFile,
  MultipartRequestError,
  readToolFileReference,
  safeUploadFileName,
  safeUploadMimeType,
} from "./multipartRequestFiles";

export function multipartHeaders(headers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(headers).filter(([key]) => !/^(content-type|content-length|content-encoding|transfer-encoding|host|connection|proxy-connection|proxy-authorization|keep-alive|te|trailer|upgrade|expect)$/i.test(key.trim())));
}

const bodyArguments = (input: unknown): Record<string, unknown> => input && typeof input === "object" && !Array.isArray(input) ? input as Record<string, unknown> : {};
const ownValue = (input: Record<string, unknown>, key: string) => Object.hasOwn(input, key) ? input[key] : undefined;
const isScalar = (value: unknown): value is string | number | boolean => typeof value === "string" || typeof value === "boolean" || typeof value === "number" && Number.isFinite(value);

function configuredScalar(field: ApiParam, args: Record<string, unknown>, name: string) {
  const supplied = field.isDynamic === false ? field.value : ownValue(args, name) ?? field.defaultValue;
  if (supplied === undefined || supplied === null) {
    if (field.required) throw new MultipartRequestError(`Enter a value for ${name}.`);
    return undefined;
  }
  if (!isScalar(supplied) || String(supplied).length > 16_000) {
    throw new MultipartRequestError(`${name} must be short text, a number or a boolean.`);
  }
  return String(supplied);
}

export function buildMultipartApiUrl(api: IApi, params: ApiParam[], input: unknown): URL {
  let base: URL;
  let endpoint: string;
  try {
    base = new URL(api.baseUrl);
    endpoint = decodeURIComponent(api.endpoint.split("?", 1)[0]);
  } catch { throw new MultipartRequestError("The registered upload endpoint is invalid."); }
  if (!/^https?:$/.test(base.protocol) || base.username || base.password || base.search || base.hash ||
      !endpoint.startsWith("/") || endpoint.startsWith("//") || /[\\?#\x00-\x20\x7f]/.test(endpoint) ||
      endpoint.split("/").some((segment) => segment === "." || segment === "..")) {
    throw new MultipartRequestError("The registered upload endpoint is invalid.");
  }
  const args = bodyArguments(input);
  const usedKeys = new Set<string>();
  const path = endpoint.replace(/\{([a-zA-Z0-9_-]+)\}|(?<=\/):([a-zA-Z0-9_-]+)/g, (_placeholder, braced, colon) => {
    const key = braced || colon;
    const field = params.find((param) => param.key.replace(/^[{:]|[}]$/g, "").trim() === key);
    const name = field?.inputName?.trim() || key;
    const value = field ? configuredScalar({ ...field, required: true }, args, name) : ownValue(args, name);
    if (!isScalar(value) || typeof value === "boolean" || !/^[a-zA-Z0-9_.~-]{1,512}$/.test(String(value)) || /^\.{1,2}$/.test(String(value))) {
      throw new MultipartRequestError(`Enter a valid ${name} for the upload destination.`);
    }
    usedKeys.add(key);
    return encodeURIComponent(String(value));
  });
  if (/[{}]/.test(path)) throw new MultipartRequestError("The registered upload path has an unsupported placeholder.");
  const url = new URL(base.origin);
  url.pathname = base.pathname.replace(/\/$/, "") + path;
  const inlineQuery = api.endpoint.includes("?") ? api.endpoint.slice(api.endpoint.indexOf("?") + 1) : "";
  url.search = inlineQuery;
  for (const [key, value] of url.searchParams) {
    if (/[{}]/.test(value) && !params.some((param) => param.key.trim() === key)) {
      throw new MultipartRequestError("Move dynamic URL query fields into Parameters before uploading.");
    }
  }
  for (const param of params) {
    const key = param.key.replace(/^[{:]|[}]$/g, "").trim();
    if (!key || usedKeys.has(key)) continue;
    const value = configuredScalar(param, args, param.inputName?.trim() || key);
    if (value === undefined) {
      if (/[{}]/.test(url.searchParams.get(key) || "")) throw new MultipartRequestError(`Enter a value for ${key}.`);
      continue;
    }
    url.searchParams.set(key, value);
  }
  return url;
}

export async function buildMultipartForm(companyId: string, fields: ApiParam[], input: unknown, signal: AbortSignal): Promise<FormData> {
  const args = bodyArguments(input);
  const body = new FormData();
  let remaining = MAX_MULTIPART_TOTAL_BYTES;
  const parts = fields.map((field) => {
    const name = multipartInputName(field);
    if (field.type !== "file") return { field, name, value: configuredScalar(field, args, name) };
    const value = ownValue(args, name);
    if (value === undefined && field.required === false) return { field, name };
    if (value === undefined) throw new MultipartRequestError(`Select a file for ${name}.`);
    return { field, name, ref: readToolFileReference(value) };
  });
  const textBytes = parts.reduce((total, part) => total + (part.value === undefined ? 0 : Buffer.byteLength(part.value)), 0);
  if (textBytes > 256 * 1024) throw new MultipartRequestError("The combined form text exceeds the size limit for this upload.", 413);
  for (const { field, name, value, ref } of parts) {
    if (ref) {
      const limit = Math.min(field.maxFileBytes ?? DEFAULT_MULTIPART_FILE_BYTES, remaining);
      const file = getRequestUploadFile(companyId, name, ref) ?? await downloadOpenAiFile(ref, limit, signal);
      if (file.size > limit) throw new MultipartRequestError(`File ${name} exceeds the size limit for this upload.`, 413);
      remaining -= file.size;
      body.append(field.key, new File([file], safeUploadFileName(file.name), { type: safeUploadMimeType(file.type) }));
    } else if (value !== undefined) body.append(field.key, value);
  }
  return body;
}
