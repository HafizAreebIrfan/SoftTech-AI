import type { JsonValue } from "../../../../domain/types/mcpjsonprimitive.types";
import type { ApiSchema } from "../../schema_analyzer/interfaces";

type WeatherObject = Record<string, unknown>;

const envelopes = ["data", "result", "response", "payload"];
const currentTemperatures = ["temp_c", "temp_f", "feelslike_c", "feelslike_f"];
const currentMeasurements = [...currentTemperatures, "humidity", "wind_kph", "chance_of_rain", "uv"];
const dailyMeasurements = ["maxtemp_c", "mintemp_c", "maxtemp_f", "mintemp_f", "avgtemp_c", "avgtemp_f", "avghumidity", "maxwind_kph", "daily_chance_of_rain", "uv"];
const hourlyMeasurements = ["temp_c", "temp_f", "feelslike_c", "feelslike_f", "humidity", "wind_kph", "chance_of_rain"];
const hourlyFields = ["time_epoch", ...hourlyMeasurements];
const maxForecastDays = 14;
const maxHoursPerDay = 24;

const object = (value: unknown): WeatherObject | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as WeatherObject : undefined;
const measurement = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const text = (value: unknown) => typeof value === "string" ? value.trim().slice(0, 160) : "";
const validDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
const hasReading = (value: WeatherObject, measurements: string[]) =>
  measurements.some((key) => measurement(value[key])) || Boolean(text(object(value.condition)?.text));

function findWeatherEnvelope(value: unknown, path = "", depth = 0): { source: WeatherObject; path: string } | undefined {
  const source = object(value);
  if (!source || source.success === false || source.ok === false || source.error) return;
  const current = object(source.current);
  const forecast = object(source.forecast)?.forecastday;
  const hasCurrent = current && currentTemperatures.some((key) => measurement(current[key])) &&
    (object(source.location) || object(current.condition));
  const hasForecast = Array.isArray(forecast) && forecast.slice(0, maxForecastDays).some((entry) => {
    const item = object(entry);
    const day = object(item?.day);
    return Boolean(day && validDate(text(item?.date)) && hasReading(day, dailyMeasurements));
  });
  if (hasCurrent || hasForecast) return { source, path };
  if (depth < 3) for (const key of envelopes) {
    const nested = findWeatherEnvelope(source[key], path ? `${path}.${key}` : key, depth + 1);
    if (nested) return nested;
  }
}

export const hasWeatherData = (value: unknown): boolean => Boolean(findWeatherEnvelope(value));

export function projectWeatherWidget(value: unknown, schema?: ApiSchema) {
  const match = findWeatherEnvelope(value);
  if (!match) return;
  const { source, path } = match;
  const hidden = (Array.isArray(schema?.fields) ? schema.fields : [])
    .filter((field) => field?.hidden).map((field) => field.path || field.key).filter(Boolean);
  const isHidden = (property: string, rowPath?: string) => {
    const paths = [property, path && `${path}.${property}`, rowPath, rowPath && schema?.dataPath && `${schema.dataPath}.${rowPath}`];
    const leaf = property.split(".").pop();
    return hidden.some((field) => field === leaf || paths.some((candidate) =>
      candidate && (candidate === field || candidate.startsWith(`${field}.`))));
  };
  const pick = (input: unknown, property: string, strings: string[], numbers: string[] = [], rowPath?: string) => {
    const result: Record<string, JsonValue> = {};
    const row = object(input);
    if (!row) return result;
    const allowed = (key: string) => !isHidden(`${property}.${key}`, rowPath === undefined ? undefined : [rowPath, key].filter(Boolean).join("."));
    for (const key of strings) {
      const value = text(row[key]);
      if (value && allowed(key)) result[key] = value;
    }
    for (const key of numbers) {
      const value = row[key];
      if (measurement(value) && allowed(key)) result[key] = value;
    }
    return result;
  };
  const conditions = (input: unknown, property: string, rowPath?: string) => pick(input, property, ["text"], ["code"], rowPath);
  const location = pick(source.location, "location", ["name", "region", "country"]);
  const current = pick(source.current, "current", ["last_updated"], currentMeasurements);
  const currentCondition = conditions(object(source.current)?.condition, "current.condition");
  if (Object.keys(currentCondition).length) current.condition = currentCondition;
  const days = object(source.forecast)?.forecastday;
  const forecastday = Array.isArray(days) && !isHidden("forecast.forecastday") ? days.slice(0, maxForecastDays).flatMap((entry) => {
    const item = object(entry);
    if (!item) return [];
    const row = pick(item, "forecast.forecastday", ["date"], [], "");
    if (!validDate(row.date)) return [];
    const day = pick(item.day, "forecast.forecastday.day", [], dailyMeasurements, "day");
    const condition = conditions(object(item.day)?.condition, "forecast.forecastday.day.condition", "day.condition");
    if (Object.keys(condition).length) day.condition = condition;
    if (!hasReading(day, dailyMeasurements)) return [];
    row.day = day;
    const hours = !isHidden("forecast.forecastday.hour", "hour") && Array.isArray(item.hour) ? item.hour.slice(0, maxHoursPerDay).flatMap((entry) => {
      const hour = pick(entry, "forecast.forecastday.hour", ["time"], hourlyFields, "hour");
      if (!hour.time && hour.time_epoch === undefined) return [];
      const condition = conditions(object(entry)?.condition, "forecast.forecastday.hour.condition", "hour.condition");
      if (Object.keys(condition).length) hour.condition = condition;
      return hasReading(hour, hourlyMeasurements) ? [hour] : [];
    }) : [];
    if (hours.length) row.hour = hours;
    return [row];
  }) : [];
  const data: Record<string, JsonValue> = {};
  if (Object.keys(location).length) data.location = location;
  if (hasReading(current, currentMeasurements)) data.current = current;
  if (forecastday.length) data.forecast = { forecastday };
  return { data, total: forecastday.length || Number(!!data.current) };
}
