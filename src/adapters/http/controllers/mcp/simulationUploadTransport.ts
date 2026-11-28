import { MIMEType } from "node:util";
import {
  isSafeMultipartInputName,
  MAX_MULTIPART_FILES,
  MAX_MULTIPART_FILE_BYTES,
  MAX_MULTIPART_TOTAL_BYTES,
} from "../../../../domain/utils/multipartApiConfig";
import type { SimulateCompanyToolParams } from "../../../../application/useCases/mcp/simulatecompanytool";
import { MultipartRequestError } from "../../../../infrastructure/mcp/tools/RegisterCompanyTools/multipartRequestFiles";

// Leave room for the JSON control part and framing, but bound the entire body.
const MAX_CONTROL_BYTES = 250_000;
export const MAX_SIMULATION_UPLOAD_BYTES = MAX_MULTIPART_TOTAL_BYTES + MAX_CONTROL_BYTES + 50_000;
const FILE_PREFIX = "file:";

export const isSimulationMultipart = (contentType?: string): boolean =>
  contentType?.split(";", 1)[0].trim().toLowerCase() === "multipart/form-data";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function readExpectedUpdatedAt(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.length > 40 || !/^\d{4}-\d{2}-\d{2}T/.test(value) || !Number.isFinite(Date.parse(value))) {
    throw new MultipartRequestError("The saved configuration revision is invalid.");
  }
  return value;
}

export function readSimulationTarget(
  mode: unknown, apiId: unknown, revision: unknown,
): Pick<SimulateCompanyToolParams, "mode" | "expectedApiId" | "expectedUpdatedAt"> {
  const expectedUpdatedAt = readExpectedUpdatedAt(revision);
  if (mode === undefined && apiId === undefined) return expectedUpdatedAt ? { expectedUpdatedAt } : {};
  if (mode !== "api-test") throw new MultipartRequestError("The simulation mode is invalid.");
  if (!expectedUpdatedAt || typeof apiId !== "string" || !apiId.trim() || apiId !== apiId.trim() || apiId.length > 128) {
    throw new MultipartRequestError("API testing requires the saved API identity and configuration revision.");
  }
  return { mode, expectedApiId: apiId, expectedUpdatedAt };
}

function readSimulationControl(value: string): SimulateCompanyToolParams {
  if (Buffer.byteLength(value) > MAX_CONTROL_BYTES) {
    throw new MultipartRequestError("The simulation request details are too large.", 413);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new MultipartRequestError("The simulation request details must be valid JSON.");
  }
  if (!isRecord(parsed) || Object.keys(parsed).some((key) => !["toolName", "prompt", "args", "expectedUpdatedAt", "mode", "expectedApiId"].includes(key)) ||
      typeof parsed.toolName !== "string" || !parsed.toolName.trim() || parsed.toolName.length > 128 ||
      typeof parsed.prompt !== "string" || !isRecord(parsed.args)) {
    throw new MultipartRequestError("Provide a tool name, a text prompt and an arguments object.");
  }
  return { toolName: parsed.toolName, prompt: parsed.prompt, args: parsed.args,
    ...readSimulationTarget(parsed.mode, parsed.expectedApiId, parsed.expectedUpdatedAt) };
}

// Bound part count before formData() creates a File/string for every part. A raw
// byte limit alone still permits a large number of tiny parts to be allocated.
function boundPartCount(body: Buffer, contentType: string) {
  let boundary: string | null = null;
  try { boundary = new MIMEType(contentType).params.get("boundary"); } catch { /* rejected below */ }
  if (!boundary || boundary.length > 70 || !/^[\x20-\x7e]+$/.test(boundary)) {
    throw new MultipartRequestError("Invalid multipart simulation boundary.");
  }
  const marker = Buffer.from(`--${boundary}`);
  let count = 0;
  for (let at = body.indexOf(marker); at !== -1; at = body.indexOf(marker, at + marker.length)) {
    if (at !== 0 && body[at - 1] !== 10) continue;
    const after = body[at + marker.length];
    if (after === 45) continue; // closing delimiter
    if ((after === 13 || after === 10 || after === 32 || after === 9) && ++count > MAX_MULTIPART_FILES + 1) {
      throw new MultipartRequestError("The request contains too many multipart parts.");
    }
  }
}

/** One JSON text part and zero or one actual File per exact `file:<MCP input name>`. */
export async function parseSimulationUpload(
  body: unknown,
  contentType: string,
): Promise<SimulateCompanyToolParams> {
  if (!isSimulationMultipart(contentType) || !Buffer.isBuffer(body) || body.length === 0) {
    throw new MultipartRequestError("A multipart simulation request is required.");
  }
  if (body.length > MAX_SIMULATION_UPLOAD_BYTES) {
    throw new MultipartRequestError("The simulation upload is too large.", 413);
  }

  boundPartCount(body, contentType);
  let form: FormData;
  try {
    const bytes = body.buffer instanceof ArrayBuffer
      ? new Uint8Array(body.buffer, body.byteOffset, body.byteLength)
      : new Uint8Array(body);
    form = await new Response(bytes, { headers: { "Content-Type": contentType } }).formData();
  } catch {
    // Never propagate parser messages or a body buffer to the HTTP error logger.
    throw new MultipartRequestError("Invalid multipart simulation request.");
  }

  const files = new Map<string, File>();
  let request: string | undefined;
  let totalBytes = 0;
  form.forEach((part, partName) => {
    if (partName === "request") {
      if (request !== undefined || typeof part !== "string") {
        throw new MultipartRequestError("Provide exactly one text request part with the simulation details.");
      }
      request = part;
      return;
    }

    const name = partName.startsWith(FILE_PREFIX) ? partName.slice(FILE_PREFIX.length) : "";
    if (!isSafeMultipartInputName(name) || name !== name.trim() || typeof part === "string") {
      throw new MultipartRequestError("Unexpected simulation upload part.");
    }
    if (files.has(name) || files.size >= MAX_MULTIPART_FILES) {
      throw new MultipartRequestError(`Provide one file per field and at most ${MAX_MULTIPART_FILES} files.`);
    }
    if (!part.name.trim() || part.name.length > 255 || /[\u0000-\u001f\u007f]/.test(part.name) || part.type.length > 128 ||
        (part.type !== "" && !/^[a-z0-9!#$%&'*+.^_`|~-]+\/[a-z0-9!#$%&'*+.^_`|~-]+$/i.test(part.type))) {
      throw new MultipartRequestError("One of the selected files has invalid metadata.");
    }
    totalBytes += part.size;
    if (part.size > MAX_MULTIPART_FILE_BYTES || totalBytes > MAX_MULTIPART_TOTAL_BYTES) {
      throw new MultipartRequestError("Selected files exceed the 10 MB upload limit.", 413);
    }
    files.set(name, part);
  });

  if (request === undefined) throw new MultipartRequestError("Provide exactly one text request part.");
  return { ...readSimulationControl(request), files };
}
