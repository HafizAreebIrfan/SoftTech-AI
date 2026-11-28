const pollutants = ["pm2_5", "pm10", "o3", "no2", "so2", "co", "nh3", "no"] as const;
export type Pollutant = typeof pollutants[number];

const object = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;

const airQualityIndex = (value: unknown): number | undefined => {
  const number = typeof value === "string" && /^[1-5]$/.test(value.trim()) ? Number(value) : value;
  return typeof number === "number" && Number.isInteger(number) && number >= 1 && number <= 5 ? number : undefined;
};

function readSample(value: unknown) {
  const sample = object(value);
  if (!sample) return;
  const index = airQualityIndex(object(sample.main)?.aqi ?? sample["main.aqi"] ?? sample.aqi);
  const components = object(sample.components);
  const concentrations = pollutants.flatMap((key) => {
    const reading = components?.[key] ?? sample[`components.${key}`] ?? sample[key];
    return typeof reading === "number" && Number.isFinite(reading) && reading >= 0
      ? [{ key, value: reading }] : [];
  });
  if (index !== undefined || concentrations.length) return { index, concentrations };
}

function readCandidates(data: unknown, records: readonly unknown[]): unknown[] {
  if (Array.isArray(data)) return data;
  let row = object(data);
  for (let depth = 0; row && depth < 4; depth++) {
    if (Array.isArray(row.list)) return row.list;
    if (Array.isArray(row.data)) return row.data;
    if (readSample(row)) return [row];
    row = ["data", "result", "response", "payload"].map((key) => object(row?.[key])).find(Boolean);
  }
  return [...records];
}

export function readAirQuality(data: unknown, records: readonly unknown[] = []) {
  for (const candidate of readCandidates(data, records).slice(0, 96)) {
    const sample = readSample(candidate);
    if (sample) return sample;
  }
}

export function hasAirQualityShape(data: unknown, records: readonly unknown[] = []) {
  return readCandidates(data, records).slice(0, 96).some((candidate) => {
    const row = object(candidate);
    if (!row) return false;
    if (airQualityIndex(object(row.main)?.aqi ?? row["main.aqi"] ?? row.aqi) !== undefined) return true;
    const components = object(row.components);
    return !!components && pollutants.some((key) => typeof components[key] === "number" && Number.isFinite(components[key]) && (components[key] as number) >= 0);
  });
}
