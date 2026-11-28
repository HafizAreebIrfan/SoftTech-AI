import type {
  CurrentWeather,
  ForecastDay,
  WeatherCondition,
  WeatherData,
  WeatherTemperature,
} from "./weather.types";

const asObject = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

const text = (value: unknown): string | undefined =>
  typeof value === "string" ? value.trim() || undefined : undefined;

const number = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

const temperature = (celsius: unknown, fahrenheit: unknown): WeatherTemperature | undefined => {
  const c = number(celsius);
  const f = number(fahrenheit);
  return c !== undefined ? { value: c, unit: "°C" }
    : f !== undefined ? { value: f, unit: "°F" }
    : undefined;
};

const iconUrl = (value: unknown): string | undefined => {
  const src = text(value);
  if (!src || !/^(?:https?:)?\/\//i.test(src)) return undefined;
  try {
    const url = new URL(src.startsWith("//") ? `https:${src}` : src);
    if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) {
      return url.href;
    }
  } catch {
    // An invalid or missing provider image can use the local condition icon.
  }
  return undefined;
};

const condition = (value: unknown): WeatherCondition | undefined => {
  const row = asObject(value);
  const label = text(row?.text);
  const icon = iconUrl(row?.icon);
  return label || icon ? { text: label, icon } : undefined;
};

const currentWeather = (value: unknown): CurrentWeather | undefined => {
  const row = asObject(value);
  if (!row) return undefined;
  const current = {
    temperature: temperature(row.temp_c, row.temp_f),
    feelsLike: temperature(row.feelslike_c, row.feelslike_f),
    condition: condition(row.condition),
    humidity: number(row.humidity),
    windKph: number(row.wind_kph),
    rainChance: number(row.chance_of_rain),
    uv: number(row.uv),
  };
  return Object.values(current).some((reading) => reading !== undefined) ? current : undefined;
};

export const readWeatherForecastRows = (value: unknown): unknown[] | undefined => {
  const row = asObject(value);
  const days = asObject(row?.forecast)?.forecastday;
  // Legacy schema projection sometimes retained only the collection leaf key.
  return Array.isArray(days) ? days : Array.isArray(row?.forecastday) ? row.forecastday : undefined;
};

const locationName = (value: unknown): string | undefined => {
  const location = asObject(value);
  return [text(location?.name), text(location?.region), text(location?.country)]
    .filter(Boolean).join(", ") || undefined;
};

// Match provider-shaped legacy data, not arbitrary objects with a `current` or `forecast` key.
export const isWeatherData = (value: unknown): boolean => {
  const row = asObject(value);
  if (!row || ("coord" in row && "list" in row)) return false;
  if (readWeatherForecastRows(row) !== undefined) return true;

  const current = currentWeather(row.current);
  return current !== undefined && (
    current.temperature !== undefined ||
    current.feelsLike !== undefined ||
    current.windKph !== undefined ||
    locationName(row.location) !== undefined
  );
};

const WEATHER_ENVELOPES = ["data", "result", "response", "payload"];
const readEnvelope = (row: Record<string, unknown> | undefined): unknown =>
  WEATHER_ENVELOPES.map((key) => row?.[key]).find((value) => Array.isArray(value) || asObject(value));

export const findLegacyWeatherData = (value: unknown): Record<string, unknown> | undefined => {
  let row = asObject(value);
  for (let depth = 0; row && depth < 4; depth++) {
    if (isWeatherData(row)) return row;
    row = asObject(readEnvelope(row));
  }
  return undefined;
};

const forecastDay = (value: unknown): ForecastDay | undefined => {
  const row = asObject(value);
  const date = text(row?.date);
  if (!row || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const utcDate = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(utcDate.getTime()) || utcDate.toISOString().slice(0, 10) !== date) return undefined;

  const day = asObject(row.day);
  const readings = day ?? row;
  const values = {
    high: temperature(readings.maxtemp_c, readings.maxtemp_f),
    low: temperature(readings.mintemp_c, readings.mintemp_f),
    average: temperature(readings.avgtemp_c, readings.avgtemp_f),
    condition: condition(readings.condition) ?? (day ? undefined : condition(row)),
    humidity: number(readings.avghumidity),
    windKph: number(readings.maxwind_kph),
    rainChance: number(readings.daily_chance_of_rain),
    uv: number(readings.uv),
  };
  return Object.values(values).some((reading) => reading !== undefined) ? { date, ...values } : undefined;
};

export const normalizeWeatherData = (data: unknown, records?: readonly unknown[]): WeatherData => {
  const root = asObject(data);
  const envelope = readEnvelope(root);
  const nested = findLegacyWeatherData(envelope) ?? asObject(envelope);
  // Selected rows (including []) take precedence over any other list in the payload.
  const rows = Array.isArray(records) ? records
    : readWeatherForecastRows(root) ?? readWeatherForecastRows(nested) ??
      (Array.isArray(data) ? data : Array.isArray(envelope) ? envelope : []);

  return {
    location: locationName(root?.location) ?? locationName(nested?.location),
    current: currentWeather(root?.current) ?? currentWeather(nested?.current),
    forecast: rows.flatMap((row) => {
      const day = forecastDay(row);
      return day ? [day] : [];
    }),
  };
};
