import { lookup } from "node:dns/promises";
import { get } from "node:https";
import { isIP } from "node:net";
import type { IncomingMessage } from "node:http";
import { MultipartRequestError, safeUploadFileName, safeUploadMimeType, type ToolFileReference } from "./multipartRequestFiles";

const isPublicIpv4 = (ip: string): boolean => {
  if (isIP(ip) !== 4) return false;
  const [a, b, c] = ip.split(".").map(Number);
  return a > 0 && a < 224 && a !== 10 && a !== 127 &&
    !(a === 100 && b >= 64 && b <= 127) &&
    !(a === 169 && b === 254) && !(a === 172 && b >= 16 && b <= 31) &&
    !(a === 192 && (b === 168 || b === 0 && (c === 0 || c === 2) || b === 88 && c === 99)) &&
    !(a === 198 && (b === 18 || b === 19 || b === 51 && c === 100)) &&
    !(a === 203 && b === 0 && c === 113);
};

export function approvedFileDownloadUrl(raw: string, allowedOrigins: string): URL {
  let url: URL;
  try { url = new URL(raw); }
  catch { throw new MultipartRequestError("The file download reference is invalid."); }
  const matchesOrigin = allowedOrigins.split(",").some((value) => value.trim() === url.origin);
  if (url.protocol !== "https:" || url.username || url.password || url.hash || url.port ||
      isIP(url.hostname.replace(/^\[|\]$/g, "")) || !url.hostname.includes(".") || !matchesOrigin) {
    throw new MultipartRequestError("This file source isn’t enabled. Upload the file in MCP simulation or contact your workspace administrator.");
  }
  return url;
}

function openDownload(url: URL, signal: AbortSignal): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const request = get(url, {
      signal,
      agent: false,
      family: 4,
      headers: { Accept: "*/*", "Accept-Encoding": "identity" },
      lookup: (hostname, options, callback) => {
        lookup(hostname, { family: 4, all: true }).then((addresses) => {
          if (!addresses.length || addresses.some(({ address }) => !isPublicIpv4(address))) {
            callback(new Error("Unapproved file download address"), "", 4);
          } else if (options.all) callback(null, addresses);
          else callback(null, addresses[0].address, 4);
        }).catch((error) => callback(error, "", 4));
      },
    }, resolve);
    request.on("error", reject);
  });
}

export async function downloadOpenAiFile(ref: ToolFileReference, limit: number, signal: AbortSignal): Promise<File> {
  const url = approvedFileDownloadUrl(ref.download_url, process.env.OPENAI_FILE_DOWNLOAD_ORIGINS || "");
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(12_000)]);
  try {
    const response = await openDownload(url, timeout);
    if (response.statusCode !== 200 || response.headers["content-encoding"] && response.headers["content-encoding"] !== "identity") {
      response.destroy();
      throw new MultipartRequestError("The file could not be retrieved. Select it again, or upload it in MCP simulation.", 502);
    }
    const length = response.headers["content-length"];
    if (length && Number(length) > limit) {
      response.destroy();
      throw new MultipartRequestError("The selected file exceeds the configured upload limit.", 413);
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of response) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += bytes.length;
      if (size > limit) throw new MultipartRequestError("The selected file exceeds the configured upload limit.", 413);
      chunks.push(bytes);
    }
    return new File([Uint8Array.from(Buffer.concat(chunks, size))], safeUploadFileName(ref.file_name), {
      type: safeUploadMimeType(response.headers["content-type"] || ref.mime_type),
    });
  } catch (error) {
    if (error instanceof MultipartRequestError) throw error;
    throw new MultipartRequestError("The file could not be retrieved. Select it again, or upload it in MCP simulation.", 502);
  }
}
