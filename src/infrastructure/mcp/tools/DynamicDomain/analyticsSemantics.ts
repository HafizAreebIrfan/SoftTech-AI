import type { FieldSchema } from "../../../../domain/types/mcpcollection.types";

const object = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const normalized = (key: string) => key.replace(/[^a-z0-9]/gi, "").toLowerCase();
const aggregateKey = /^(?:total(?:sales|revenue|orders|bookings|payments|customers|items|amount|spent)|net(?:sales|revenue|amount)|gross(?:sales|revenue|amount)|average(?:sale|sales|order|amount|value)|count(?:sales|orders|bookings))$/;

export function isAnalyticsResult(response: unknown): boolean {
  const data = object(response) && response.data !== undefined ? response.data : response;
  if (!object(data)) return false;
  if (Array.isArray(data.metrics) || Array.isArray(data.charts)) return true;
  return Object.entries(data).some(([key, value]) => aggregateKey.test(normalized(key)) && (typeof value === "number" || (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value)))));
}

export function analyticsMetrics(response: unknown, fields: FieldSchema[] = []): Array<{ label: string; value: string }> {
  let data = object(response) && response.data !== undefined ? response.data : response;
  if (Array.isArray(data) && data.length === 1) data = data[0];
  if (!object(data)) return [];
  const metrics: Array<{ label: string; value: string }> = [];
  const walk = (record: Record<string, unknown>, prefix = "", depth = 0) => {
    for (const [key, value] of Object.entries(record)) {
      if (metrics.length >= 20 || /password|secret|token|authorization|cookie|credential|apikey/i.test(key) || ["__proto__", "constructor", "prototype"].includes(key)) continue;
      const path = prefix ? `${prefix}.${key}` : key;
      if (fields.some((field) => field.hidden && [field.key, field.path].includes(path))) continue;
      if (["id", "_id", "page", "limit", "offset", "skip", "statusCode"].includes(key)) continue;
      if (object(value) && depth < 2) { walk(value, path, depth + 1); continue; }
      if (typeof value !== "number" && !(typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value)))) continue;
      const number = Number(value);
      if (!Number.isFinite(number)) continue;
      const field = fields.find((field) => field.key === key || field.path === path);
      const label = field?.label || path.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[._-]/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
      metrics.push({ label, value: number.toLocaleString("en-US", { maximumFractionDigits: 2 }) });
    }
  };
  walk(data);
  return metrics;
}
