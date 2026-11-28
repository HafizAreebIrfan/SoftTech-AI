import { AsyncLocalStorage } from "node:async_hooks";
import jwt from "jsonwebtoken";

export interface ToolFileReference {
  file_id: string;
  download_url: string;
  file_name?: string;
  mime_type?: string;
}

export class MultipartRequestError extends Error {
  constructor(message: string, public readonly status = 400) {
    super(message);
  }
}

export interface ApiTestObservation {
  toolName: string;
  httpStatus?: number;
  outcome?: "confirmed" | "empty" | "authentication" | "invalid-input" | "no-response" | "rejected" | "unverified";
}

interface RequestFiles {
  companyId: string;
  files: ReadonlyMap<string, File>;
  apiTest?: ApiTestObservation;
}

const requestFiles = new AsyncLocalStorage<RequestFiles>();
const localPrefix = "softtech-local:";
const localUrl = "https://dashboard-upload.invalid/";

export function withRequestUploadFiles<T>(
  companyId: string, files: ReadonlyMap<string, File>, run: () => T, apiTest?: ApiTestObservation,
): T {
  return requestFiles.run({ companyId, files, apiTest }, run);
}

// Observation only. The authenticated simulator sets this after verifying the
// saved target; the multipart executor still checks workspace access separately.
export function getRequestApiTest(companyId: string, toolName: string): ApiTestObservation | undefined {
  const scope = requestFiles.getStore();
  return scope?.companyId === companyId && scope.apiTest?.toolName === toolName ? scope.apiTest : undefined;
}

export function dashboardFileReferences(files: ReadonlyMap<string, File>): Record<string, ToolFileReference> {
  return Object.fromEntries(Array.from(files.keys(), (name) => [name, {
    file_id: localPrefix + name,
    download_url: localUrl,
  }]));
}

export function requireMultipartWorkspaceAccess(companyId: string, authorization: unknown, secret: string): "dashboard" | "mcp" {
  if (requestFiles.getStore()?.companyId === companyId) return "dashboard";
  if (secret && typeof authorization === "string") {
    const match = /^Bearer ([^\s]+)$/i.exec(authorization);
    if (match) {
      try {
        const claims = jwt.verify(match[1], secret, { algorithms: ["HS256"] });
        if (typeof claims === "object" && claims.tokenType === "access" && typeof claims.exp === "number" &&
            ["company", "admin"].includes(claims.role) && claims.id === companyId) return "mcp";
      } catch {
        // External upload tools require a verified workspace access token on the current request.
      }
    }
  }
  throw new MultipartRequestError("A verified workspace connection is required for this upload tool. Use MCP simulation if your client cannot authenticate to SoftTech.", 403);
}

export function readToolFileReference(value: unknown): ToolFileReference {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new MultipartRequestError("Select an actual file. Filenames, URLs and text aren’t file inputs.");
  }
  const ref = value as Partial<ToolFileReference>;
  if (typeof ref.file_id !== "string" || !ref.file_id.trim() || ref.file_id.length > 512 ||
      typeof ref.download_url !== "string" || !ref.download_url.trim() || ref.download_url.length > 8192 ||
      ref.file_name !== undefined && (typeof ref.file_name !== "string" || ref.file_name.length > 255) ||
      ref.mime_type !== undefined && (typeof ref.mime_type !== "string" || ref.mime_type.length > 128)) {
    throw new MultipartRequestError("The selected file reference is invalid. Select the file again.");
  }
  return { file_id: ref.file_id, download_url: ref.download_url, file_name: ref.file_name, mime_type: ref.mime_type };
}

export function getRequestUploadFile(companyId: string, field: string, ref: ToolFileReference): File | undefined {
  const scope = requestFiles.getStore();
  if (scope?.companyId === companyId && ref.file_id === localPrefix + field && ref.download_url === localUrl) {
    const file = scope.files.get(field);
    if (file) return file;
  }
  if (scope || ref.file_id.startsWith(localPrefix) || ref.download_url === localUrl) {
    throw new MultipartRequestError("Select the file in MCP simulation for this run.");
  }
  return undefined;
}

export function safeUploadFileName(name?: string): string {
  return name?.split(/[\\/]/).pop()?.replace(/[\u0000-\u001f\u007f"]/g, "_").trim().slice(0, 160) || "attachment";
}

export function safeUploadMimeType(type?: string): string {
  const value = type?.split(";", 1)[0].trim().toLowerCase() || "";
  return /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(value) ? value : "application/octet-stream";
}
