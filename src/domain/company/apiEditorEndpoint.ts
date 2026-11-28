import { endpointPathParameterNames, type ApiFieldRow } from "../../utils/mcp/apiFieldRows";
import { generateNewMcpDescription } from "../../utils/mcp/mcpAiDescription";

const safeParameterName = (key: string) => Boolean(key && key.length <= 200 && !/[\x00-\x1f\x7f]/.test(key) &&
  !key.split(".").some((part) => ["__proto__", "constructor", "prototype"].includes(part)));
const credentialName = (key: string) => /^(?:appid|key|apikey|xapikey|accesstoken|refreshtoken|token|authtoken|authorization|password|clientsecret|secret|signature|sig|xamzsignature|xgoogsignature)$/i
  .test(key.replace(/[^a-z0-9]/gi, ""));

export function prepareEditorEndpoint(input: string, existing: ApiFieldRow[], authHeader?: string) {
  const value = input.trim();
  let url: URL;
  try {
    if (!/^https?:\/\//i.test(value)) throw new Error();
    url = new URL(value);
  } catch { throw new Error("Enter a complete HTTP or HTTPS endpoint."); }
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.hash) {
    throw new Error("Enter an HTTP(S) endpoint without embedded credentials or a fragment.");
  }

  const rows = [...existing];
  const pathKeys = endpointPathParameterNames(url.pathname);
  const rowKey = (row: ApiFieldRow) => row.key.trim().replace(/^[{:]|[}]$/g, "");
  const pathHas = (key: string) => [...pathKeys].some((name) => name.toLowerCase() === key.toLowerCase());
  const query = new Map<string, string[]>();
  for (const [key, value] of url.searchParams) {
    const values = query.get(key);
    if (values) values.push(value);
    else query.set(key, [value]);
  }
  let added = 0;
  let retained = 0;
  let reused = 0;
  const extracted = new Set<string>();
  for (const key of pathKeys) {
    if (!rows.some((row) => rowKey(row).toLowerCase() === key.toLowerCase())) {
      rows.push({ key, type: "string", isDynamic: true, required: true, location: "path" });
      added++;
    }
  }
  for (const [key, values] of query) {
    if (credentialName(key) || authHeader?.trim().toLowerCase() === key.toLowerCase()) {
      throw new Error("Remove credentials from the URL. Use Authentication or a static parameter if the provider requires a query key.");
    }
    if (!safeParameterName(key)) throw new Error("One URL query parameter has an unsupported name.");
    const saved = rows.find((row) => rowKey(row) === key);
    if (saved?.location === "path" && !pathHas(key)) throw new Error("This URL uses a query key already configured as a path input. Update that parameter in Request before saving.");
    if (values.length > 1 || pathHas(key)) {
      if (saved && !pathHas(key)) throw new Error("This URL repeats a query parameter that already has a row. Remove that row or use one value in the URL.");
      retained++;
      continue;
    }
    extracted.add(key);
    if (saved) { reused++; continue; }
    rows.push({ key, value: values[0], type: "string", isDynamic: true, location: "query" });
    added++;
  }
  const remaining = url.search.slice(1).split("&").filter((part) => part &&
    !extracted.has(new URLSearchParams(part).keys().next().value ?? ""));
  const pathname = url.pathname.replace(/%7B([a-zA-Z0-9_-]+)%7D/gi, "{$1}");
  const endpoint = pathname + (remaining.length ? `?${remaining.join("&")}` : "");
  return { baseUrl: url.origin, endpoint, href: url.origin + endpoint, rows, added, retained, reused };
}

export function draftEditorDescription(input: { name: string; method: string; endpoint: string; companyName?: string; params: ApiFieldRow[]; body: ApiFieldRow[]; isMultipart?: boolean }) {
  const fieldNames = (rows: ApiFieldRow[]) => rows.flatMap((row) => {
    const key = String(row.inputName || row.key).trim();
    return row.isDynamic !== false && safeParameterName(key) && !credentialName(key) ? [{ key }] : [];
  });
  const describe = generateNewMcpDescription({
    apiName: input.name,
    method: input.method,
    endpoint: input.endpoint.split(/[?#]/, 1)[0],
    companyName: input.companyName,
    params: fieldNames(input.params),
    body: fieldNames(input.body),
  });
  return input.isMultipart ? `${describe} Sends form data using the configured inputs.` : describe;
}
