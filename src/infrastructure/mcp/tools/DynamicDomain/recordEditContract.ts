import type { WidgetEditContract, WidgetEditField, WidgetEditIdentifier, WidgetEditableRole } from "../../../../domain/types/genericWidget.types";
import { normalizeConfiguredParameters } from "../RegisterCompanyTools/apihandler";
import { buildCustomMcpInputSchema } from "../../Schemas/InputSchema/genericwidgetinputschema";

const object = (value: unknown): value is Record<string, any> => typeof value === "object" && value !== null && !Array.isArray(value);
const cleanKey = (value: unknown) => String(value || "").trim().replace(/^\{|\}$|^:/g, "");
const normalized = (value: string) => value.replace(/[^a-z0-9]/gi, "").toLowerCase();
const safePath = (value: string) => value.length > 0 && value.length <= 200 && value.split(".").every((part) => /^[a-zA-Z0-9_-]+$/.test(part) && !["__proto__", "constructor", "prototype"].includes(part) && !/password|secret|token|authorization|cookie|credential|apikey/i.test(part));
const hasValue = (value: unknown) => value !== undefined && value !== null && String(value).trim() !== "";
const parseSchema = (value: unknown): Record<string, any> | undefined => object(value) ? value : undefined;

function identityKeys(key: string, onlyPathVariable: boolean): string[] {
  const name = normalized(key);
  if (name === "id") return ["id", "_id"];
  if (["key", "issuekey", "ticketkey", "reference"].includes(name)) return [key, "key", "issueKey", "reference"];
  if (name.endsWith("idorkey")) return ["id", "_id", "key", "issueKey", "reference"];
  if (onlyPathVariable && /id$/.test(name) && !/^(tenant|company|organization|org|team|project|account|user|owner|assignee|status|transition|priority)id$/.test(name)) return [key, "id", "_id"];
  return [key];
}

export function buildRecordIdentifiers(api: any): WidgetEditIdentifier[] | undefined {
  let endpoint = String(api?.endpoint || "").split("?")[0];
  try { endpoint = decodeURIComponent(endpoint); } catch { return undefined; }
  const pathVariables = Array.from(endpoint.matchAll(/\{([a-zA-Z0-9_-]+)\}|(?:^|\/)\:([a-zA-Z0-9_-]+)/g), (match) => match[1] || match[2]);
  if (!pathVariables.length || pathVariables.length > 6) return undefined;
  const params = normalizeConfiguredParameters(api.params);
  const body = normalizeConfiguredParameters(api.body);
  const advertised = buildCustomMcpInputSchema([...params, ...body], api).shape;
  const identifiers: WidgetEditIdentifier[] = [];
  for (const key of pathVariables) {
    if (!safePath(key)) return undefined;
    const configured = params.find((param) => normalized(cleanKey(param.key)) === normalized(key));
    if (configured && configured.isDynamic !== true) return undefined;
    const inputName = configured ? cleanKey(configured.inputName || configured.key) : "id";
    if (!safePath(inputName) || !Object.hasOwn(advertised, inputName) || (!configured && pathVariables.length !== 1) || identifiers.some((entry) => entry.inputName === inputName)) return undefined;
    const recordPath = configured?.recordPath;
    if (recordPath !== undefined && (typeof recordPath !== "string" || !safePath(recordPath))) return undefined;
    identifiers.push({ inputName, recordKeys: recordPath ? [recordPath] : [...new Set(identityKeys(key, pathVariables.length === 1))] });
  }
  return identifiers;
}

function editableRole(path: string, configuredRole?: unknown): WidgetEditableRole | undefined {
  if (["status", "assignee", "description"].includes(String(configuredRole))) return configuredRole as WidgetEditableRole;
  const parts = path.split(".").map(normalized);
  if (parts.some((part) => ["assignee", "assignedto", "assigneduser", "assigneeid", "assignedtoid"].includes(part))) return "assignee";
  if (parts.some((part) => ["status", "state", "statusid"].includes(part))) return "status";
  if (["description", "desc"].includes(parts[parts.length - 1])) return "description";
  return undefined;
}

function acceptedOptions(value: unknown): WidgetEditField["options"] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > 100) return undefined;
  const result: NonNullable<WidgetEditField["options"]> = [];
  for (const option of value) {
    const rawValue = object(option) ? option.value : option;
    const label = object(option) ? option.label : String(option);
    if (!((typeof rawValue === "string" && rawValue.trim() && rawValue.length <= 200) || (typeof rawValue === "number" && Number.isFinite(rawValue))) || typeof label !== "string" || !label.trim() || label.length > 200) return undefined;
    result.push({ label: label.trim(), value: rawValue });
  }
  return new Set(result.map((option) => String(option.value))).size === result.length ? result : undefined;
}

function sourceKeyFor(path: string, role: WidgetEditableRole): string | undefined {
  const parts = path.split(".");
  const leaf = parts[parts.length - 1];
  if (["id", "accountid", "userid", "name"].includes(normalized(leaf)) && parts.slice(0, -1).some((part) => editableRole(part) === role)) return leaf;
  if (["assigneeid", "assignedtoid", "statusid"].includes(normalized(leaf))) return "id";
  return undefined;
}

export function buildRecordEditContract(api: any, refreshApi?: { api: any; tool: string }): WidgetEditContract | undefined {
  const method = String(api?.method).toUpperCase();
  if (method !== "PATCH" && !(method === "PUT" && api.uiConfig?.inlineEdit?.partialUpdates === true)) return undefined;
  const identifiers = buildRecordIdentifiers(api);
  if (!identifiers) return undefined;
  const params = normalizeConfiguredParameters(api.params);
  const body = normalizeConfiguredParameters(api.body);
  if (!body.length || body.some((field) => (field.isDynamic === false && hasValue(field.value)) || (field.isDynamic === true && hasValue(field.defaultValue)))) return undefined;
  const advertised = buildCustomMcpInputSchema([...params, ...body], api).shape;
  const pathKeys = new Set(identifiers.map((entry) => entry.inputName));
  if ([...params, ...body].some((field) => {
    const mapped = Array.isArray(api.inputFieldMap) ? api.inputFieldMap.find((entry: any) => cleanKey(entry.key) === cleanKey(field.key)) : undefined;
    return field.isDynamic === true && (field.required === true || mapped?.required === true) && !pathKeys.has(cleanKey(field.inputName || field.key));
  })) return undefined;
  const fields: WidgetEditField[] = [];
  for (const field of body) {
    const key = cleanKey(field.key);
    const inputName = cleanKey(field.inputName || field.key);
    if (field.isDynamic !== true || !safePath(key) || !safePath(inputName) || !Object.hasOwn(advertised, inputName)) continue;
    const schema = parseSchema(field.inputSchema);
    const role = editableRole(key, field.uiRole);
    if (!role) continue;
    const recordPath = field.recordPath;
    if (recordPath !== undefined && (typeof recordPath !== "string" || !safePath(recordPath))) continue;
    const type = field.type || schema?.type;
    let valuePath: string | undefined;
    let sourceKey = sourceKeyFor(key, role);
    let valueSchema = schema;
    let format: WidgetEditField["format"];
    if (type === "object") {
      if (role === "description" && field.editFormat === "text-document") {
        format = "text-document";
      } else if (object(schema?.properties)) {
        const candidates = Object.entries(schema.properties).filter(([name, child]) => safePath(name) && object(child) && ["string", "number", "integer"].includes(String(child.type)) && ["id", "accountId", "userId", "name", "value"].includes(name));
        if (candidates.length !== 1 || (Array.isArray(schema.required) && schema.required.some((name: unknown) => name !== candidates[0][0]))) continue;
        valuePath = candidates[0][0];
        sourceKey = valuePath;
        valueSchema = candidates[0][1] as Record<string, any>;
        format = ["number", "integer"].includes(String(valueSchema.type)) ? "number" : "text";
      } else continue;
    } else if (["string", "text", "number", "integer", undefined].includes(type)) {
      format = ["number", "integer"].includes(type) ? "number" : "text";
    } else continue;
    const rawOptions = field.options ?? field.enum ?? valueSchema?.enum;
    const options = acceptedOptions(rawOptions);
    if (rawOptions !== undefined && !options) continue;
    if (role === "description" && options) continue;
    const leaf = key.split(".").pop() || "";
    const directRole = editableRole(leaf);
    if (!recordPath && !sourceKey && directRole !== role) continue;
    if (recordPath) sourceKey = undefined;
    fields.push({
      role,
      label: role === "status" ? "Status" : role === "assignee" ? "Assignee" : "Description",
      inputName,
      ...(recordPath ? { recordPath } : {}),
      ...(valuePath ? { valuePath } : {}),
      ...(sourceKey ? { sourceKey } : {}),
      format,
      ...(format === "text-document" ? { documentVersion: 1 } : {}),
      ...(options ? { options } : {}),
    });
  }
  const unambiguous = fields.filter((field) => fields.filter((candidate) => candidate.role === field.role).length === 1);
  if (!unambiguous.length) return undefined;
  const refreshIdentifiers = refreshApi && String(refreshApi.api.method || "GET").toUpperCase() === "GET" ? buildRecordIdentifiers(refreshApi.api) : undefined;
  const refreshParams = refreshApi ? normalizeConfiguredParameters(refreshApi.api.params) : [];
  const canRefresh = refreshIdentifiers && !refreshParams.some((field) => field.required === true && field.isDynamic === true && !refreshIdentifiers.some((entry) => entry.inputName === cleanKey(field.inputName || field.key)));
  return { identifiers, fields: unambiguous, ...(canRefresh && refreshApi ? { refresh: { tool: refreshApi.tool, identifiers: refreshIdentifiers } } : {}) };
}
