import type { FieldSchema } from "../../../../domain/entities/GenericWidget";
import { getValue } from "../../../../utils/schema/getValue";
import { env } from "../../../../infrastructure/config/env";

const mediaKeys = ["$image", "thumbnail", "thumbnailUrl", "image", "imageUrl", "images", "photos", "photo", "picture", "pictures", "gallery", "media", "coverImage", "productImages", "avatar", "logo", "icon"];
const sourceKeys = ["url", "src", "href", "original", ...mediaKeys];
const maxImages = 20;

function imageUrl(value: string, base?: string) {
  const text = value.trim().replace(/^["']|["']$/g, "");
  if (/^data:image\/(?:png|jpeg|gif|webp|avif);base64,[a-z0-9+/=]+$/i.test(text)) return text;
  if (/[\\\x00-\x1f\x7f]/.test(text) || !text) return;
  try {
    const src = text.startsWith("//") ? `https:${text}` : text;
    if (!base && !/^https?:\/\//i.test(src)) return;
    const url = new URL(src, base);
    if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { return; }
}

export function extractAllImageUrls(value: unknown, base?: string): string[] {
  const urls = new Set<string>();
  function visit(input: unknown, depth: number) {
    if (depth > 4 || urls.size >= maxImages) return;
    if (typeof input === "string") {
      const parts = input.trim().startsWith("data:") ? [input] : input.split(/,\s*(?=https?:\/\/|\/|data:)/i);
      for (const part of parts.slice(0, maxImages)) {
        const url = imageUrl(part, base);
        if (url) urls.add(url);
        if (urls.size >= maxImages) break;
      }
    } else if (Array.isArray(input)) {
      for (const child of input.slice(0, maxImages)) visit(child, depth + 1);
    } else if (input && typeof input === "object") {
      const row = input as Record<string, unknown>;
      for (const key of sourceKeys) if (Object.hasOwn(row, key)) visit(row[key], depth + 1);
    }
  }
  visit(value, 0);
  return [...urls];
}

export function extractFirstImageUrl(value: unknown): string | null {
  return extractAllImageUrls(value, typeof value === "string" && /^\/(?!\/)/.test(value.trim()) ? env.apiBaseUrl : undefined)[0] ?? null;
}

export function extractRecordImages(record: Record<string, unknown>, fields: readonly FieldSchema[] = [], base?: unknown): string[] {
  const mediaFields = fields.filter((field) => !field.hidden && (field.type === "image" || field.uiRole === "image"));
  const hidden = fields.filter((field) => field.hidden).map((field) => (field.path || field.key).toLowerCase());
  const visible = (path: string) => !hidden.some((value) => path.toLowerCase() === value || path.toLowerCase().startsWith(`${value}.`));
  const explicit = mediaFields.filter((field) => visible(field.path || field.key)).map((field) => getValue(record, field.path || field.key) ?? record[field.key]);
  const usual = mediaKeys.filter((key) => visible(key) && Object.hasOwn(record, key))
    .filter((key) => key !== "$image" || !fields.some((field) => field.hidden && (field.type === "image" || field.uiRole === "image" || mediaKeys.includes(field.key))))
    .map((key) => record[key]);
  let origin: string | undefined;
  try { if (typeof base === "string") { const url = new URL(base); if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) origin = url.origin; } } catch { /* Relative images require a registered origin. */ }
  return extractAllImageUrls([...explicit, ...usual], origin);
}

export const getRawImageUrl = extractFirstImageUrl;
