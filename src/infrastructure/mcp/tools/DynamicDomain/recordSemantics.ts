import type { FieldSchema } from "../../../../domain/types/mcpcollection.types";

export type SemanticKind = "work-item" | "document";
const object = (value: unknown): value is Record<string, any> => typeof value === "object" && value !== null && !Array.isArray(value);
const normalized = (key: string) => key.replace(/[^a-z0-9]/gi, "").toLowerCase();
const privateKey = /password|secret|token|authorization|cookie|credential|apikey/i;
const descriptor = (value: unknown, depth = 0): string | null => {
  if (depth > 4) return null;
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (object(value)) for (const key of ["displayName", "fullName", "displayValue", "name", "value", "text", "label", "title", "username"]) {
    const text = descriptor(value[key], depth + 1);
    if (text) return text;
  }
  return null;
};

const companionKey = (key: string) => /^(names|schema|schemas|fieldnames|fieldlabels|fieldschema|fieldschemas|metadata|meta|operation|pagination)$/.test(normalized(key));
const displayKey = (key: string) => /^(renderedfields|displayfields|formattedfields)$/.test(normalized(key));
const businessKey = (key: string) => /^(fields|properties|attributes|record|data|result|response|payload)$/.test(normalized(key));
export const isWorkItemRelationshipKey = (key: string): boolean => /^(parent|parentticket|parentissue|parentid|parentkey|subtasks|childtickets|issuelinks|linkedtickets|linkedissues|linkedworkitems)$/.test(normalized(key));

export function semanticValue(record: unknown, keys: string[], fields: FieldSchema[] = [], roles: string[] = []): unknown {
  const hiddenPaths = fields.filter((field) => field.hidden).map((field) => field.path || field.key);
  const hidden = new Set(fields.filter((field) => field.hidden).flatMap((field) => [normalized(field.key), normalized(field.path || field.key)]));
  const allowedPath = (path: string) => !path.split(".").some((part) => privateKey.test(part) || ["__proto__", "constructor", "prototype"].includes(part)) && !hiddenPaths.some((hiddenPath) => path === hiddenPath || path.startsWith(`${hiddenPath}.`));
  const dataPath = (path: string) => !path.split(".").some(companionKey);
  const present = (value: unknown) => value !== undefined && value !== null && value !== "";
  const returnedValue = (value: unknown, names: string[]) => object(value) && present(value.value) && [value.name, value.label].some((label) => typeof label === "string" && names.some((name) => normalized(name) === normalized(label))) ? value.value : value;
  for (const display of [false, true]) {
    for (const field of fields) {
      const path = field.path || field.key;
      if (field.hidden || privateKey.test(field.key) || !allowedPath(path) || !dataPath(path) || path.split(".").some(displayKey) !== display ||
          !(Boolean(field.uiRole && roles.includes(field.uiRole)) || keys.some((key) => normalized(key) === normalized(field.key)))) continue;
      let value = record;
      for (const part of path.split(".")) value = object(value) && Object.hasOwn(value, part) ? value[part] : undefined;
      if (value === undefined && object(record) && allowedPath(field.key) && Object.hasOwn(record, field.key)) value = record[field.key];
      if (present(value)) return returnedValue(value, [...keys, field.key, field.uiRole || ""]);
    }
    for (const wanted of keys) {
      if (hidden.has(normalized(wanted))) continue;
      const queue: Array<{ value: unknown; depth: number; path: string; display: boolean }> = [{ value: record, depth: 0, path: "", display: false }];
      let count = 0;
      while (queue.length && count++ < 150) {
        const item = queue.shift()!;
        if (Array.isArray(item.value)) {
          if (item.depth < 4) for (const value of item.value.slice(0, 100)) {
            if (object(value) && typeof (value.key ?? value.field) === "string" && Object.hasOwn(value, "value")) queue.push({ ...item, value, depth: item.depth + 1 });
          }
          continue;
        }
        if (!object(item.value)) continue;
        const fieldKey = item.value.key ?? item.value.field;
        if (typeof fieldKey === "string" && Object.hasOwn(item.value, "value")) {
          const fieldPath = item.path ? `${item.path}.${fieldKey}` : fieldKey;
          if (privateKey.test(fieldKey) || hidden.has(normalized(fieldKey)) || !allowedPath(fieldPath)) continue;
          if (item.display === display && normalized(fieldKey) === normalized(wanted) && present(item.value.value)) return returnedValue(item.value.value, [wanted]);
        }
        const children: typeof queue = [];
        for (const [key, value] of Object.entries(item.value)) {
          const path = item.path ? `${item.path}.${key}` : key;
          if (!allowedPath(path) || !dataPath(path) || hidden.has(normalized(key)) || hidden.has(normalized(path))) continue;
          const isDisplay = item.display || displayKey(key);
          if (isDisplay === display && key.startsWith("$") === wanted.startsWith("$") && normalized(key) === normalized(wanted) && present(value)) return returnedValue(value, [wanted]);
          if (item.depth < 4 && !isWorkItemRelationshipKey(key) && (object(value) || Array.isArray(value)) && (display || !isDisplay)) children.push({ value, depth: item.depth + 1, path, display: isDisplay });
        }
        children.sort((a, b) => Number(businessKey(b.path.split(".").pop() || "")) - Number(businessKey(a.path.split(".").pop() || "")));
        queue.push(...children);
      }
    }
  }
  return undefined;
}

export function inferSemanticKind(record: unknown, fields: FieldSchema[] = []): SemanticKind | null {
  if (!object(record)) return null;
  const get = (keys: string[], roles: string[] = []) => semanticValue(record, keys, fields, roles);
  const title = descriptor(get(["summary", "subject", "title", "$title", "name"], ["title", "document_title"]));
  const status = descriptor(get(["status", "state", "$status"], ["status"]));
  const reference = descriptor(get(["key", "issueKey", "reference", "number"], ["identifier"]));
  const identity = reference || descriptor(get(["id", "_id"]));
  const workflow = [get(["priority", "severity"], ["priority"]), get(["assignee", "assignedTo", "assignedUser"], ["assignee"]), get(["issueType", "taskType", "ticketType", "workItemType"]), get(["dueDate", "duedate", "deadline"], ["due_date"])].filter((value) => value !== undefined && value !== null).length;
  const price = get(["unitPrice", "price", "dailyRate", "nightlyRate", "salePrice"]);
  const declaredType = descriptor(get(["documentType", "contentType", "type", "kind"]));
  const declaredMime = descriptor(get(["mimeType", "mediaType"]));
  if (title && price == null && (Boolean(declaredType && /^(document|page|article|report|note|text|file)$/i.test(declaredType)) || Boolean(declaredMime && /^(text\/|application\/(?:pdf|vnd\..*(?:document|sheet)|msword))/i.test(declaredMime)))) return "document";
  if (title && status && price == null && ((identity && (workflow > 0 || Boolean(reference && /^[A-Za-z][A-Za-z0-9_]*-\d+$/.test(reference)))) || workflow >= 2)) return "work-item";
  const body = get(["body", "content", "documentBody", "markdown", "html", "storage"], ["document_body", "content"]);
  const type = descriptor(get(["documentType", "contentType", "type", "kind"]));
  const mime = descriptor(get(["mimeType", "mediaType"]));
  const documentType = Boolean(type && /^(document|page|article|report|note|text|file)$/i.test(type));
  const textFile = Boolean(mime && /^(text\/|application\/(?:pdf|vnd\..*(?:document|sheet)|msword))/i.test(mime));
  const longContent = typeof body === "string" ? body.trim().length >= 80 : object(body) && ["content", "children", "storage", "value", "blocks"].some((key) => body[key] !== undefined);
  if (title && price == null && (documentType || textFile || longContent)) return "document";
  return null;
}

export function extractOperationReceipt(response: unknown): Record<string, string | null> {
  const root = object(response) ? response : {};
  const operation = object(root.operation) ? root.operation : root;
  const rawAction = typeof root.operation === "string" ? root.operation : operation.action ?? operation.operation;
  const explicit = root.created === true ? "create" : root.updated === true ? "update" : root.deleted === true ? "delete" : null;
  const candidate = typeof rawAction === "string" ? rawAction.toLowerCase() : "";
  const action = ["create", "update", "delete"].includes(candidate) ? candidate : explicit;
  const hasOperationContext = action !== null || operation !== root || Object.prototype.hasOwnProperty.call(root, "outcome");
  const status = !hasOperationContext ? "" : typeof operation.status === "string" ? operation.status.toLowerCase() : typeof operation.outcome === "string" ? operation.outcome.toLowerCase() : "";
  const failed = root.success === false || operation.success === false || Boolean(root.error) || Boolean(operation.error) || (Array.isArray(root.errors) && root.errors.length > 0) || (object(root.errors) && Object.keys(root.errors).length > 0) || (Array.isArray(operation.errors) && operation.errors.length > 0) || (object(operation.errors) && Object.keys(operation.errors).length > 0) || ["failed", "failure", "error", "rejected"].includes(status);
  const pending = ["pending", "accepted", "queued", "processing", "in_progress"].includes(status);
  const confirmed = Boolean(explicit) || (action !== null && (operation.success === true || root.success === true || ["succeeded", "success", "completed", "confirmed"].includes(status)));
  return { action, outcome: failed ? "failed" : pending ? "pending" : confirmed ? "confirmed" : "unknown", message: descriptor(operation.message ?? root.message)?.slice(0, 500) || null };
}
