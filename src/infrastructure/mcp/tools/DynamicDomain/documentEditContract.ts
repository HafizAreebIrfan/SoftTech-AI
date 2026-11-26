import type { WidgetDocumentEditContract, WidgetDocumentEditBinding } from "../../../../domain/types/genericWidget.types";
import { normalizeConfiguredParameters } from "../RegisterCompanyTools/apihandler";
import { buildRecordIdentifiers } from "./recordEditContract";
import { buildCustomMcpInputSchema } from "../../Schemas/InputSchema/genericwidgetinputschema";

const object = (value: unknown): value is Record<string, any> => typeof value === "object" && value !== null && !Array.isArray(value);
const safe = (path: string) => typeof path === "string" && path.length > 0 && path.length <= 200 && path.split(".").every((part) => /^[a-zA-Z0-9_-]+$/.test(part) && !["__proto__", "constructor", "prototype"].includes(part) && !/password|secret|token|authorization|cookie|credential|apikey/i.test(part));
const keyFor = (field: any) => String(field.inputName || field.key || "").trim();

export function buildDocumentEditContract(api: any, refreshApi?: { api: any; tool: string }): WidgetDocumentEditContract | undefined {
  if (!["PUT", "PATCH"].includes(String(api.method).toUpperCase())) return undefined;
  const identifiers = buildRecordIdentifiers(api);
  if (!identifiers) return undefined;
  const params = normalizeConfiguredParameters(api.params);
  const body = normalizeConfiguredParameters(api.body);
  if (!body.length || body.some((field) => field.defaultValue !== undefined || (field.isDynamic !== true && !(String(field.key).toLowerCase() === "status" && field.value === "current")))) return undefined;
  const advertised = buildCustomMcpInputSchema([...params, ...body], api).shape;
  if (body.some((field) => !safe(keyFor(field)) || (field.isDynamic === true && !Object.hasOwn(advertised, keyFor(field)))) || new Set(body.map(keyFor)).size !== body.length) return undefined;
  const bodyFields = body.filter((field) => /^(body|content|documentBody)$/i.test(field.key));
  if (bodyFields.length !== 1) return undefined;
  const content = bodyFields[0];
  if (!["object", "string"].includes(content.type)) return undefined;
  if (params.some((field) => field.isDynamic === true && field.required === true && !identifiers.some((binding) => binding.inputName === keyFor(field)))) return undefined;
  let sample = content.value;
  if (typeof sample === "string") { try { sample = JSON.parse(sample); } catch {} }
  const properties = object(content.inputSchema?.properties) ? content.inputSchema.properties : undefined;
  const representation = object(sample) && typeof sample.representation === "string" ? sample.representation : properties?.representation?.const;
  const format = representation === "storage" || representation === "html" ? "html" : content.editFormat === "html" ? "html" : content.type === "string" ? "text" : undefined;
  if (!format) return undefined;
  const valuePath = content.type === "object" && object(sample) && typeof sample.value === "string" ? "value" : content.type === "object" && properties?.value?.type === "string" ? "value" : undefined;
  if (content.type === "object" && (!valuePath || Object.keys(object(sample) ? sample : properties || {}).some((key) => !["representation", "value"].includes(key)))) return undefined;
  const bindings: WidgetDocumentEditBinding[] = [];
  for (const field of body.filter((field) => field !== content)) {
    const inputName = keyFor(field);
    const key = String(field.key).replace(/[_-]/g, "").toLowerCase();
    if (["id", "documentid", "pageid", "recordid"].includes(key)) bindings.push({ inputName, role: "identifier", recordKeys: [String(field.recordPath || "id")] });
    else if (["title", "name", "subject"].includes(key) && field.type !== "object") bindings.push({ inputName, role: "title", recordKeys: [String(field.recordPath || field.key)] });
    else if (["status", "state"].includes(key) && field.type !== "object") bindings.push({ inputName, role: "status", recordKeys: [String(field.recordPath || field.key)] });
    else if (key === "version" && field.type === "object") {
      let versionSample = field.value;
      if (typeof versionSample === "string") { try { versionSample = JSON.parse(versionSample); } catch {} }
      const numberSchema = field.inputSchema?.properties?.number;
      if ((!object(versionSample) || !Object.hasOwn(versionSample, "number") || Object.keys(versionSample).some((name) => name !== "number")) && !["number", "integer"].includes(numberSchema?.type)) return undefined;
      bindings.push({ inputName, role: "version", recordKeys: [String(field.recordPath || "version.number")], valuePath: "number", increment: 1 });
    } else if (["version", "versionnumber"].includes(key) && ["number", "integer"].includes(field.type)) bindings.push({ inputName, role: "version", recordKeys: [String(field.recordPath || "version")], increment: 1 });
    else return undefined;
  }
  if (bindings.some((binding) => binding.recordKeys.some((path) => !safe(path)))) return undefined;
  const refreshIdentifiers = refreshApi && String(refreshApi.api.method).toUpperCase() === "GET" ? buildRecordIdentifiers(refreshApi.api) : undefined;
  if (bindings.some((binding) => binding.role === "version") && !refreshIdentifiers) return undefined;
  const refreshArguments: Record<string, string | number | boolean> = {};
  if (refreshApi) for (const field of normalizeConfiguredParameters(refreshApi.api.params)) {
    if (!/^(body-format|include-version|representation|format)$/i.test(String(field.key))) continue;
    const value = field.defaultValue ?? field.value;
    if ((typeof value === "string" && value.trim() && !/\{\{|\$\{/.test(value)) || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) refreshArguments[keyFor(field)] = value;
  }
  if (content.recordPath && !safe(content.recordPath)) return undefined;
  return {
    identifiers,
    body: { inputName: keyFor(content), ...(content.recordPath ? { recordPath: content.recordPath } : {}), ...(valuePath ? { valuePath } : {}), ...(representation ? { representation, representationPath: "representation" } : {}), format },
    bindings,
    ...(refreshIdentifiers && refreshApi ? { refresh: { tool: refreshApi.tool, identifiers: refreshIdentifiers, ...(Object.keys(refreshArguments).length ? { arguments: refreshArguments } : {}) } } : {}),
  };
}
