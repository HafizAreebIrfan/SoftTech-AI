import type { CompanySnapshot, SavedApi } from "./companySnapshot";

export const MAX_SAMPLE_RESPONSE_SIZE = 250_000;

const sampleOf = (api?: SavedApi) => api?.sampleResponse !== undefined ? api.sampleResponse : api?.sampleresponse;

export function hasSampleResponse(api: SavedApi): boolean {
  const sample = sampleOf(api);
  return sample != null && (typeof sample !== "string" || Boolean(sample.trim()));
}

export function readSampleResponse(api?: SavedApi): string {
  const sample = sampleOf(api);
  if (sample == null) return "";
  return typeof sample === "string" ? sample : JSON.stringify(sample, null, 2);
}

export function serializeSampleResponse(text: string): string {
  if (new TextEncoder().encode(text).length > MAX_SAMPLE_RESPONSE_SIZE) throw new Error("Sample JSON must be 250 KB or smaller.");
  let sample: unknown;
  try { sample = JSON.parse(text); }
  catch { throw new Error("Enter valid JSON for the sample response."); }
  const serialized = JSON.stringify(sample);
  if (JSON.stringify(serialized).length > MAX_SAMPLE_RESPONSE_SIZE) throw new Error("Sample JSON must be 250 KB or smaller.");
  return serialized;
}

export function savedApiId(api: SavedApi): string {
  const id = api.id || api._id;
  return typeof id === "string" && id === id.trim() ? id : "";
}

export function selectSavedTestApi(before: CompanySnapshot, after: CompanySnapshot, api?: SavedApi): SavedApi | undefined {
  if (before._id !== after._id || !after.updatedAt || !Number.isFinite(Date.parse(after.updatedAt))) return;
  const id = api && savedApiId(api);
  if (api && !id) return;
  const existing = new Set(before.apis.map(savedApiId));
  const matches = after.apis.filter((candidate) => {
    const candidateId = savedApiId(candidate);
    return Boolean(candidateId && (api ? candidateId === id : !existing.has(candidateId)));
  });
  return matches.length === 1 ? matches[0] : undefined;
}
