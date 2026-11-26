import { IApi } from "../../../../domain/types/company.types";

/**
 * Deterministic "Search Recovery" helpers.
 *
 * Many upstream APIs (e.g. dummyjson, most SQL "LIKE" searches, exact-match
 * engines) return an empty collection when the query does not match verbatim.
 * A user asking for "shirts for men" becomes q="men shirts", which matches
 * nothing even though a men's shirt exists.
 *
 * These helpers let the API handler relax such queries generically for ANY
 * company/entity (products, orders, packages, hotels, cars, ...) without
 * hard-coding a single domain. They are pure functions with no HTTP or
 * framework dependency so they stay easy to test.
 */

export interface SearchRecoveryInfo {
  recovered?: boolean;
  empty?: boolean;
  originalQuery?: string;
  effectiveQuery?: string;
}

// Common parameter names that represent a free-text search across companies.
// Intentionally excludes exact-lookup fields like "name"/"id" so we never
// relax a precise fetch-by-identifier call.
const SEARCH_PARAM_KEYS = new Set([
  "q",
  "query",
  "search",
  "searchterm",
  "searchquery",
  "keyword",
  "keywords",
  "term",
  "text",
  "s",
]);

// Parameter names that represent filters/categories. When a filter-only API
// returns empty, we try dropping the filter or promoting it to a search query.
const FILTER_PARAM_KEYS = new Set([
  "category",
  "type",
  "status",
  "filter",
  "tag",
  "tags",
  "brand",
  "brandname",
  "categoryid",
  "category_id",
  "categoryname",
  "category_name",
  "genre",
  "department",
  "section",
  "group",
  "grouping",
]);

// Filler words that carry no search signal on their own. Exported so the
// relevance filter (tool handler) shares one source of truth with search
// recovery. Generic across companies/industries — never entity words.
export const STOPWORDS = new Set([
  "for",
  "the",
  "a",
  "an",
  "and",
  "or",
  "of",
  "in",
  "on",
  "to",
  "with",
  "me",
  "my",
  "our",
  "show",
  "list",
  "find",
  "get",
  "all",
  "any",
  "some",
  "please",
  "available",
  "near",
  "around",
  "looking",
  "want",
  "need",
  "this",
  "that",
  "from",
  "view",
  "see",
]);

/**
 * Finds the first array anywhere in the response (shallow first, then nested),
 * regardless of the wrapper key. Works for `[...]`, `{ products: [...] }`,
 * `{ data: { items: [...] } }`, etc.
 */
const findFirstArray = (value: any): any[] | null => {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return null;

  for (const child of Object.values(value)) {
    if (Array.isArray(child)) return child;
  }

  for (const child of Object.values(value)) {
    if (child && typeof child === "object") {
      const nested = findFirstArray(child);
      if (nested) return nested;
    }
  }

  return null;
};

/**
 * Detects a single-record payload by SHAPE only (no entity, industry, or
 * product name involved): an object rich in record-level scalar fields —
 * meaningful strings, nonzero numbers, true booleans — e.g. a user profile,
 * order detail, vehicle detail. Collection/list payloads carry only a couple
 * of metadata strings/zeroes, and pagination metadata is excluded here so it
 * can never tip the verdict. Used to stop an empty sub-resource array
 * (e.g. permissions/groups/roles lists embedded in a detail response) from
 * being mistaken for "the search returned no records".
 */
const isSingleRecordShape = (response: Record<string, any>): boolean => {
  const collectionMeta = /^(total|count|size|totalresults|totalcount|totalitems)$/i;
  let meaningful = 0;
  for (const [key, val] of Object.entries(response)) {
    if (val === null || val === undefined) continue;
    if (
      typeof val === "string" &&
      val.trim() !== "" &&
      !collectionMeta.test(key) &&
      !/^(ok|success|error|failure|true|false)$/i.test(val.trim())
    ) {
      meaningful++;
    } else if (typeof val === "number" && val !== 0 && !collectionMeta.test(key)) {
      meaningful++;
    } else if (val === true) {
      meaningful++;
    }
    if (meaningful >= 2) return true;
  }
  return false;
};

/**
 * Generic "did this search come back empty?" check. Treats an empty collection
 * array, or an explicit zero total/count, as empty. A scalar or a single
 * object (no collection array) is NOT considered an empty search result, so we
 * never relax a legitimate single-record response.
 */
export const isEmptyResult = (response: any): boolean => {
  if (response === null || response === undefined) return true;
  if (Array.isArray(response)) return response.length === 0;
  if (typeof response !== "object") return false;

  const collection = findFirstArray(response);
  if (collection) {
    if (collection.length > 0) return false;
    // The first array found by the nested walk is empty. That is only
    // "no records" when the payload is actually a collection result — a
    // rich single-record object containing an empty sub-resource array
    // (metadata like permissions/groups/roles) is a valid record.
    if (isSingleRecordShape(response)) return false;
    return true;
  }

  for (const key of [
    "total",
    "count",
    "totalResults",
    "totalCount",
    "totalItems",
  ]) {
    if (typeof response[key] === "number" && response[key] === 0) return true;
  }

  return false;
};

/**
 * Toggles a word between singular and plural using light, language-agnostic
 * heuristics. Returns "" when no sensible variant exists.
 */
export const toggleNumber = (word: string): string => {
  const value = word.trim();
  if (value.length < 3) return "";
  const lower = value.toLowerCase();

  // Plural -> singular
  if (lower.endsWith("ies")) return `${value.slice(0, -3)}y`;
  if (/(ses|xes|zes|ches|shes)$/.test(lower)) return value.slice(0, -2);
  if (lower.endsWith("s") && !lower.endsWith("ss")) return value.slice(0, -1);

  // Singular -> plural
  if (/(s|x|z|ch|sh)$/.test(lower)) return `${value}es`;
  if (lower.endsWith("y") && !/[aeiou]y$/.test(lower))
    return `${value.slice(0, -1)}ies`;
  return `${value}s`;
};

/**
 * Builds an ordered list of relaxed query candidates for an original search
 * string. Strategy (option 1 – tokenize, then drop):
 *   1. Each significant word, head-noun first (e.g. "men shirts" -> "shirts").
 *   2. Its singular/plural variant (e.g. "shirts" -> "shirt").
 *   3. An empty string as the final fallback => omit the query entirely and
 *      return the full catalog/list.
 * Capped so we never hammer the upstream API.
 */
export const buildRelaxedQueries = (original: string): string[] => {
  const value = String(original || "").trim();
  const nonEmpty: string[] = [];

  const add = (candidate: string) => {
    const trimmed = candidate.trim();
    if (!trimmed || trimmed === value || nonEmpty.includes(trimmed)) return;
    nonEmpty.push(trimmed);
  };

  const tokens = value
    .split(/[^a-zA-Z0-9]+/)
    .map((token) => token.trim())
    .filter(Boolean);

  const significant = tokens.filter(
    (token) => token.length >= 2 && !STOPWORDS.has(token.toLowerCase()),
  );

  // Head-noun heuristic: the last words in English are usually the subject,
  // so try them first ("men shirts" -> "shirts" -> "shirt").
  for (const token of [...significant].reverse()) {
    add(token);
    add(toggleNumber(token));
  }

  // Single-token searches: also try toggling the whole phrase.
  if (significant.length <= 1) {
    add(toggleNumber(value));
  }

  const relaxed = nonEmpty.slice(0, 4);
  relaxed.push(""); // final fallback: drop the query -> full list/catalog
  return relaxed;
};

/**
 * Detects whether this API exposes a free-text search parameter and, if the
 * caller supplied a value for it, returns the api-side key, the input-side
 * name, and the current value. Returns null when there is nothing to relax.
 */
export const detectSearchParam = (
  api: IApi,
  input: any,
): { key: string; inputName: string; value: string } | null => {
  const flat: Record<string, any> = {
    ...(input && typeof input === "object" && input.params &&
    typeof input.params === "object"
      ? input.params
      : {}),
    ...(input && typeof input === "object" ? input : {}),
  };

  const params = Array.isArray(api.params) ? api.params : [];

  for (const param of params) {
    if (!param || param.isDynamic === false) continue;

    const key = String(param.key || "")
      .replace(/^\{|\}$/g, "")
      .trim();
    if (!key) continue;

    const inputName = String(param.inputName || key).trim();

    const isSearchField =
      SEARCH_PARAM_KEYS.has(key.toLowerCase()) ||
      SEARCH_PARAM_KEYS.has(inputName.toLowerCase());
    if (!isSearchField) continue;

    const raw = flat[inputName] ?? flat[key];
    if (typeof raw === "string" && raw.trim()) {
      return { key, inputName, value: raw.trim() };
    }
  }

  return null;
};

/**
 * Detects filter/category parameters in the input. Returns an array of
 * detected filter params with their keys, input names, and current values.
 * Used when a filter-only API returns empty — we try dropping the filter
 * or promoting the filter value to a search query.
 */
export const detectFilterParams = (
  api: IApi,
  input: any,
): Array<{ key: string; inputName: string; value: string }> => {
  const flat: Record<string, any> = {
    ...(input && typeof input === "object" && input.params &&
    typeof input.params === "object"
      ? input.params
      : {}),
    ...(input && typeof input === "object" ? input : {}),
  };

  const params = Array.isArray(api.params) ? api.params : [];
  const filters: Array<{ key: string; inputName: string; value: string }> = [];

  for (const param of params) {
    if (!param || param.isDynamic === false) continue;

    const key = String(param.key || "")
      .replace(/^\{|\}$/g, "")
      .trim();
    if (!key) continue;

    const inputName = String(param.inputName || key).trim();

    const isFilterField =
      FILTER_PARAM_KEYS.has(key.toLowerCase()) ||
      FILTER_PARAM_KEYS.has(inputName.toLowerCase());
    if (!isFilterField) continue;

    const raw = flat[inputName] ?? flat[key];
    if (typeof raw === "string" && raw.trim()) {
      filters.push({ key, inputName, value: raw.trim() });
    }
  }

  return filters;
};
