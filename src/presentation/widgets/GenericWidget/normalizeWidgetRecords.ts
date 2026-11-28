import type { CollectionResult } from "../../../domain/entities/GenericWidget";
import { inferRecordKind } from "../../../domain/widgets/recordSemantics";
import { isWeatherData, readWeatherForecastRows } from "../components/WeatherBlock/weatherData";

const ENVELOPES = ["data", "result", "response", "payload"];
const ID_KEYS = ["id", "_id", "key", "$title"];
const DETAIL_LAYOUTS = ["general", "detail", "details", "profile"];
const ANCILLARY_ARRAY_KEYS = new Set([
  "tags", "labels", "attachment", "attachments", "linkedtickets", "linkedissues",
  "linkedworkitems", "subtasks", "childtickets", "issuelinks",
]);

const asObject = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

const ownValue = (value: unknown, key: string): unknown =>
  value !== null && typeof value === "object" && Object.hasOwn(value, key)
    ? (value as Record<string, unknown>)[key]
    : undefined;

const hasValue = (value: unknown) =>
  (typeof value === "string" && value.trim() !== "") ||
  (typeof value === "number" && Number.isFinite(value));

export function normalizeWidgetRecords(data: unknown, collection?: CollectionResult) {
  const path = typeof collection?.dataPath === "string" ? collection.dataPath.trim() : "";
  const parts = path ? path.split(".") : [];
  const fields = collection?.fields ?? [];
  const primaryKey = fields[0]?.key || collection?.itemLabel || "category";
  const isSemantic = (row: unknown) => inferRecordKind(row, fields) !== null;

  const result = (rawData: unknown, rows: unknown[]) => ({
    // Keep an outer operation receipt available to the semantic renderer.
    rawData: rawData !== data && rows.length > 0 && rows.every(isSemantic) ? data : rawData,
    records: rows.every((item) => item !== null && typeof item === "object")
      ? rows
      : rows.map((item, idx) => item !== null && typeof item === "object" ? item : {
          [primaryKey]: item,
          $title: String(item),
          id: idx + 1,
          _id: String(idx + 1),
        }),
  });

  // Backend projection may already have applied the path and returned rows.
  if (Array.isArray(data)) return result(data, data);

  const readDeclared = (candidate: unknown) => {
    if (parts.length === 0) return undefined;
    const declared = parts.reduce<unknown>(ownValue, candidate);
    if (Array.isArray(declared)) return result(candidate, declared);
    if (asObject(declared) && isSemantic(declared)) return result(data, [declared]);
    return undefined;
  };

  // The path is relative to the original payload first, before envelope unwrapping.
  const declared = readDeclared(data);
  if (declared) return declared;

  const candidates = [data];
  while (candidates.length < 4) {
    const record = asObject(candidates[candidates.length - 1]);
    const nested = ENVELOPES.map((key) => ownValue(record, key))
      .find((value) => Array.isArray(value) || asObject(value));
    if (nested === undefined) break;
    const declared = readDeclared(nested);
    if (declared) return declared;
    candidates.push(nested);
  }

  if (parts.length) {
    // Older results may expose the declared key literally or only its leaf.
    for (const key of new Set([path, parts[parts.length - 1]])) {
      for (const candidate of candidates) {
        const declared = ownValue(candidate, key);
        if (Array.isArray(declared)) return result(candidate, declared);
      }
    }
  }

  const weather = collection?.purpose === "weather";
  for (const [index, candidate] of candidates.entries()) {
    if (Array.isArray(candidate)) return result(candidate, candidate);
    const record = asObject(candidate);
    if (!record) return result(candidate, []);

    const nested = candidates[index + 1];
    if (isWeatherData(record) || (weather && (asObject(record.location) || nested === undefined))) {
      const days = readWeatherForecastRows(record) ??
        (Array.isArray(nested) ? nested : readWeatherForecastRows(nested));
      return result(candidate, days ?? []);
    }

    const detail = ID_KEYS.some((key) => hasValue(ownValue(record, key))) ||
      ((collection?.purpose === "profile" || DETAIL_LAYOUTS.includes(collection?.layout?.toLowerCase() ?? "")) &&
        ["title", "name"].some((key) => hasValue(ownValue(record, key)))) ||
      (isSemantic(record) && !isSemantic(nested));
    if (detail) return result(candidate, [record]);
    if (nested === undefined) {
      const list = !path ? Object.entries(record).find(([key, value]) =>
        Array.isArray(value) && !ANCILLARY_ARRAY_KEYS.has(key.toLowerCase().replace(/[_-]/g, "")),
      )?.[1] : undefined;
      return result(candidate, Array.isArray(list) ? list : [record]);
    }
  }

  return result(data, []);
}
