export type RecordKind = "work-item" | "document";
export interface SemanticField { key: string; path?: string; uiRole?: string; hidden?: boolean }
export interface OperationReceipt {
  action: "create" | "update" | "delete" | null;
  outcome: "confirmed" | "pending" | "failed" | "unknown";
  message: string | null;
}
export interface SemanticRecord {
  kind: RecordKind;
  title: string;
  identifier: string | null;
  status: string | null;
  priority: string | null;
  owner: string | null;
  author: string | null;
  category: string | null;
  created: string | null;
  updated: string | null;
  due: string | null;
  labels: string[];
  labelsRecorded: boolean;
  ownerRecorded: boolean;
  body: string | null;
  url: string | null;
}

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const keyOf = (key: string) => key.replace(/[^a-z0-9]/gi, "").toLowerCase();
const privateKey = /password|secret|token|authorization|cookie|credential|apikey/i;
const unsafePart = (part: string) => privateKey.test(part) || ["__proto__", "constructor", "prototype"].includes(part);
const atPath = (value: unknown, path: string): unknown => {
  let current = value;
  for (const part of path.split(".")) {
    if (!object(current) || unsafePart(part) || !Object.hasOwn(current, part)) return undefined;
    current = current[part];
  }
  return current;
};

const companionKey = (key: string) => /^(names|schema|schemas|fieldnames|fieldlabels|fieldschema|fieldschemas|metadata|meta|operation|pagination)$/.test(keyOf(key));
const displayKey = (key: string) => /^(renderedfields|displayfields|formattedfields)$/.test(keyOf(key));
const businessKey = (key: string) => /^(fields|properties|attributes|record|data|result|response|payload)$/.test(keyOf(key));
const relationshipKey = /^(parent|parentticket|parentissue|subtasks|childtickets|issuelinks|linkedtickets|linkedissues|linkedworkitems)$/;

export function semanticValue(record: unknown, fields: SemanticField[], keys: string[], roles: string[] = [], includeEmpty = false): unknown {
  const hiddenPaths = fields.filter((field) => field.hidden).map((field) => field.path || field.key);
  const hidden = new Set(fields.filter((field) => field.hidden).flatMap((field) => [keyOf(field.key), keyOf(field.path || field.key)]));
  const allowedPath = (path: string) => !path.split(".").some(unsafePart) && !hiddenPaths.some((hiddenPath) => path === hiddenPath || path.startsWith(`${hiddenPath}.`));
  const dataPath = (path: string) => !path.split(".").some(companionKey);
  const present = (value: unknown) => value !== undefined && (includeEmpty || (value !== null && value !== ""));
  const available = (value: unknown, display: boolean) => present(value) && (!display || (value !== null && value !== ""));
  const returnedValue = (value: unknown, names: string[]) => object(value) && present(value.value) &&
    [value.name, value.label].some((label) => typeof label === "string" && names.some((name) => keyOf(name) === keyOf(label))) ? value.value : value;
  const explicitValue = (field: SemanticField) => {
    const path = field.path || field.key;
    let value = atPath(record, path);
    if (value === undefined && object(record) && allowedPath(field.key) && dataPath(field.key) && Object.hasOwn(record, field.key)) value = record[field.key];
    const parts = path.split(".");
    const parent = atPath(record, parts.slice(0, -1).join("."));
    if (parts.length > 1 && /^(label|name|title)$/i.test(parts[parts.length - 1]) && object(parent) && present(parent.value) &&
        typeof value === "string" && [...keys, field.key, field.uiRole || ""].some((key) => keyOf(key) === keyOf(String(value)))) value = parent.value;
    return returnedValue(value, [...keys, field.key, field.uiRole || ""]);
  };
  const scan = (display: boolean): unknown => {
    for (const wanted of keys) {
      if (hidden.has(keyOf(wanted))) continue;
      const queue: Array<{ value: unknown; depth: number; path: string; display: boolean }> = [{ value: record, depth: 0, path: "", display: false }];
      let visited = 0;
      while (queue.length && visited++ < 150) {
        const entry = queue.shift()!;
        if (Array.isArray(entry.value)) {
          if (entry.depth < 4) for (const child of entry.value.slice(0, 100)) {
            if (object(child) && typeof (child.key ?? child.field) === "string" && Object.hasOwn(child, "value")) queue.push({ ...entry, value: child, depth: entry.depth + 1 });
          }
          continue;
        }
        if (!object(entry.value)) continue;
        const fieldKey = entry.value.key ?? entry.value.field;
        if (typeof fieldKey === "string" && Object.hasOwn(entry.value, "value")) {
          const fieldPath = entry.path ? `${entry.path}.${fieldKey}` : fieldKey;
          if (unsafePart(fieldKey) || hidden.has(keyOf(fieldKey)) || !allowedPath(fieldPath)) continue;
          if (entry.display === display && keyOf(fieldKey) === keyOf(wanted) && available(entry.value.value, display)) return returnedValue(entry.value.value, [wanted]);
        }
        const children: typeof queue = [];
        for (const [key, value] of Object.entries(entry.value)) {
          const path = entry.path ? `${entry.path}.${key}` : key;
          if (!allowedPath(path) || !dataPath(path) || hidden.has(keyOf(key)) || hidden.has(keyOf(path))) continue;
          const isDisplay = entry.display || displayKey(key);
          if (isDisplay === display && key.startsWith("$") === wanted.startsWith("$") && keyOf(key) === keyOf(wanted) && available(value, display)) return returnedValue(value, [wanted]);
          if (entry.depth < 4 && !relationshipKey.test(keyOf(key)) && (object(value) || Array.isArray(value)) && (display || !isDisplay)) children.push({ value, depth: entry.depth + 1, path, display: isDisplay });
        }
        children.sort((a, b) => Number(businessKey(b.path.split(".").pop() || "")) - Number(businessKey(a.path.split(".").pop() || "")));
        queue.push(...children);
      }
    }
    return undefined;
  };
  for (const display of [false, true]) {
    for (const field of fields) {
      const path = field.path || field.key;
      if (field.hidden || unsafePart(field.key) || !allowedPath(path) || !dataPath(path) || path.split(".").some(displayKey) !== display ||
          !(Boolean(field.uiRole && roles.includes(field.uiRole)) || keys.some((key) => keyOf(key) === keyOf(field.key)))) continue;
      const value = explicitValue(field);
      if (available(value, display)) return value;
    }
    const value = scan(display);
    if (available(value, display)) return value;
  }
  return undefined;
}

export function descriptorText(value: unknown, depth = 0): string | null {
  if (depth > 4) return null;
  if (typeof value === "string") return value.trim().slice(0, 500) || null;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (object(value)) {
    for (const key of ["displayName", "fullName", "displayValue", "name", "value", "text", "label", "title", "username"]) {
      const text = descriptorText(value[key], depth + 1);
      if (text) return text;
    }
  }
  return null;
}

export function labelValues(value: unknown, depth = 0): string[] {
  if (depth > 4) return [];
  if (Array.isArray(value)) return value.slice(0, 20).flatMap((item) => labelValues(item, depth + 1)).slice(0, 20);
  if (typeof value === "string") return value.split(/[,;|]/).map((item) => item.trim().slice(0, 500)).filter(Boolean).slice(0, 20);
  if (object(value)) {
    for (const key of ["values", "items", "nodes", "value"]) if (value[key] !== undefined) return labelValues(value[key], depth + 1);
    const text = descriptorText(value);
    return text ? [text] : [];
  }
  return [];
}

export function richText(value: unknown, maxLength = 16000): string | null {
  let nodes = 0;
  const walk = (node: unknown, depth: number): string => {
    if (depth > 12 || nodes++ > 1000) return "";
    if (typeof node === "string") return node.slice(0, maxLength);
    if (Array.isArray(node)) {
      const inline = node.every((child) => object(child) && ["text", "hardBreak", "hard_break"].includes(String(child.type)));
      return node.slice(0, 200).map((child) => walk(child, depth + 1)).join(inline ? "" : "\n").slice(0, maxLength);
    }
    if (!object(node)) return "";
    if (node.type === "hardBreak" || node.type === "hard_break") return "\n";
    if (typeof node.text === "string") return node.text.slice(0, maxLength);
    for (const key of ["content", "children", "blocks", "paragraphs", "storage", "plainText", "markdown", "html", "value"]) {
      if (node[key] !== undefined && !privateKey.test(key)) return walk(node[key], depth + 1);
    }
    if (Array.isArray(node.rows)) return node.rows.slice(0, 100).map((row) =>
      Array.isArray(row) ? row.map((cell) => walk(cell, depth + 1)).join("\t") : walk(row, depth + 1),
    ).join("\n");
    return "";
  };
  const text = walk(value, 0)
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<!--[^]*?-->/g, "")
    .replace(/<\/?(?:p|div|h[1-6]|li|tr|br)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(?:nbsp|amp|lt|gt|quot|apos);/g, (entity) => ({ "&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" } as Record<string, string>)[entity] || entity)
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return text ? text.slice(0, maxLength) : null;
}

export function safeRecordUrl(value: unknown, base?: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const safeBase = typeof base === "string" ? safeRecordUrl(base) : null;
    const url = safeBase ? new URL(value, safeBase) : new URL(value);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password ||
        /(?:token|secret|password|api[_-]?key|signature|credential)/i.test(url.search)) return null;
    return url.href;
  } catch { return null; }
}

export function inferRecordKind(record: unknown, fields: SemanticField[] = []): RecordKind | null {
  if (!object(record)) return null;
  const get = (keys: string[], roles: string[] = []) => semanticValue(record, fields, keys, roles);
  const title = descriptorText(get(["summary", "subject", "title", "$title", "name"], ["title", "document_title"]));
  const status = descriptorText(get(["status", "state", "$status"], ["status"]));
  const reference = descriptorText(get(["key", "issueKey", "reference", "number"], ["identifier"]));
  const identity = reference || descriptorText(get(["id", "_id"]));
  const priority = get(["priority", "severity"], ["priority"]);
  const owner = get(["assignee", "assignedTo", "assignedUser"], ["assignee"]);
  const type = descriptorText(get(["issueType", "taskType", "ticketType", "workItemType"]));
  const due = get(["dueDate", "duedate", "deadline"], ["due_date"]);
  const workflow = [priority, owner, type, due].filter((value) => value !== undefined && value !== null).length;
  const unitPrice = get(["unitPrice", "price", "dailyRate", "nightlyRate", "salePrice"]);
  const declaredType = descriptorText(get(["documentType", "contentType", "type", "kind"]));
  const declaredMime = descriptorText(get(["mimeType", "mediaType"]));
  if (title && unitPrice == null && (Boolean(declaredType && /^(document|page|article|report|note|text|file)$/i.test(declaredType)) || Boolean(declaredMime && /^(text\/|application\/(?:pdf|vnd\..*(?:document|sheet)|msword))/i.test(declaredMime)))) return "document";
  if (title && status && unitPrice == null && ((identity && (workflow > 0 || Boolean(reference && /^[A-Za-z][A-Za-z0-9_]*-\d+$/.test(reference)))) || workflow >= 2)) return "work-item";

  const content = get(["body", "content", "documentBody", "markdown", "html", "storage"], ["document_body", "content"]);
  const documentType = descriptorText(get(["documentType", "contentType", "type", "kind"]));
  const mime = descriptorText(get(["mimeType", "mediaType"]));
  const isDocumentType = Boolean(documentType && /^(document|page|article|report|note|text|file)$/i.test(documentType));
  const isTextFile = Boolean(mime && /^(text\/|application\/(?:pdf|vnd\..*(?:document|sheet)|msword))/i.test(mime));
  const body = richText(content);
  const structuredBody = object(content) && ["content", "children", "storage", "value", "blocks"].some((key) => content[key] !== undefined);
  if (title && unitPrice == null && (isDocumentType || isTextFile || structuredBody || (body && body.length >= 80))) return "document";
  return null;
}

export function projectSemanticRecord(record: unknown, fields: SemanticField[] = [], declaredKind?: RecordKind): SemanticRecord | null {
  const kind = declaredKind || inferRecordKind(record, fields);
  if (!kind || !object(record)) return null;
  const get = (keys: string[], roles: string[] = [], includeEmpty = false) => semanticValue(record, fields, keys, roles, includeEmpty);
  const text = (keys: string[], roles: string[] = []) => descriptorText(get(keys, roles));
  const tags = get(["labels", "tags"], ["labels"], true);
  const assignee = get(["assignee", "assignedTo", "assignedUser", "owner"], ["assignee"], true);
  const priority = get(["priority", "severity"], ["priority"]);
  const priorityValue = object(priority) && priority.value !== undefined &&
    ["priority", "severity"].some((key) => keyOf(String(priority.name || priority.label || "")) === keyOf(key)) ? priority.value : priority;
  return {
    kind,
    title: text(kind === "work-item" ? ["summary", "subject"] : ["title", "name", "subject"]) || text(kind === "work-item" ? ["title", "$title", "name"] : ["title", "name", "subject", "$title"], ["document_title", "title"]) || "Untitled record",
    identifier: text(kind === "document" ? ["key", "reference", "id", "_id"] : ["key", "issueKey", "reference", "number", "id", "_id"], ["identifier"]),
    status: text(["status", "state", "$status"], ["status"]),
    priority: descriptorText(priorityValue),
    owner: descriptorText(assignee),
    author: text(["author", "createdBy", "reporter", "submittedBy"], ["author"]),
    category: text(kind === "work-item" ? ["issueType", "taskType", "ticketType", "workItemType"] : ["documentType", "contentType", "type", "mimeType"]),
    created: text(["createdAt", "created", "creationDate"], ["created_at"]),
    updated: text(["updatedAt", "updated", "modifiedAt", "lastModified"], ["updated_at"]),
    due: text(["dueDate", "duedate", "deadline"], ["due_date"]),
    labels: labelValues(tags),
    labelsRecorded: tags !== undefined,
    ownerRecorded: assignee !== undefined,
    body: richText(get(kind === "work-item" ? ["description", "$description", "body"] : ["body", "content", "documentBody", "markdown", "html", "storage", "description"], kind === "work-item" ? ["description"] : ["document_body", "content", "description"])),
    url: (() => {
      const hiddenLink = fields.some((field) => field.hidden && ["_links", "_links.webui", "_links.base", "webui", "base"].includes(field.path || field.key));
      const links = !hiddenLink && object(record._links) ? record._links : null;
      if (links && typeof links.base === "string" && typeof links.webui === "string") {
        const base = safeRecordUrl(links.base);
        if (base) {
          const prefix = new URL(base).pathname.replace(/\/$/, "");
          const relative = links.webui.startsWith("/") && prefix && prefix !== "/" && !links.webui.startsWith(`${prefix}/`) ? `${base.replace(/\/$/, "")}${links.webui}` : links.webui;
          const href = safeRecordUrl(relative, base);
          if (href) return href;
        }
      }
      return safeRecordUrl(get(["webUrl", "browserUrl", "htmlUrl", "publicUrl", "permalink", "webui", "url", "link"], ["link"]), get(["linksBase", "baseUrl", "base"]));
    })(),
  };
}

export function extractSemanticRecords(value: unknown, dataPath?: string): unknown[] {
  if (Array.isArray(value)) return value;
  if (!object(value)) return [];
  const declared = dataPath ? atPath(value, dataPath) : undefined;
  if (Array.isArray(declared)) return declared;
  if (object(declared)) return [declared];
  const queue: Array<{ value: Record<string, unknown>; depth: number }> = [{ value, depth: 0 }];
  let visited = 0;
  while (queue.length && visited++ < 60) {
    const entry = queue.shift()!;
    const entries = Object.entries(entry.value).filter(([key]) => !privateKey.test(key));
    if (!["id", "_id", "key"].some((key) => Object.hasOwn(entry.value, key))) {
      const nested = entries.find(([key, child]) => ["data", "result", "response", "payload"].includes(keyOf(key)) && object(child) && inferRecordKind(child));
      if (nested) return [nested[1]];
    }
    if (inferRecordKind(entry.value)) return [entry.value];
    for (const [, child] of entries) {
      if (Array.isArray(child) && child.some(object)) return child;
    }
    for (const [key, child] of entries) {
      if (entry.depth < 3 && object(child) && ["data", "result", "response", "payload"].includes(keyOf(key))) queue.push({ value: child, depth: entry.depth + 1 });
    }
  }
  return [value];
}

export function readToolOperationReceipt(value: unknown): OperationReceipt {
  if (!object(value)) return readOperationReceipt(value);
  const content = object(value.structuredContent) ? value.structuredContent : value;
  const meta = object(value._meta) && object(value._meta.widget) && object(value._meta.widget.metadata) ? value._meta.widget.metadata : object(content.metadata) ? content.metadata : {};
  const receipt = readOperationReceipt(meta.operationReceipt || content.data || content);
  return value.isError === true ? { ...receipt, outcome: "failed" } : receipt;
}

export function readOperationReceipt(value: unknown): OperationReceipt {
  const envelope = object(value) ? value : {};
  const operation = object(envelope.operation) ? envelope.operation : envelope;
  const rawAction = typeof envelope.operation === "string" ? envelope.operation : operation.action ?? operation.operation;
  const actionText = typeof rawAction === "string" ? rawAction.toLowerCase() : "";
  const explicitFlag = envelope.created === true ? "create" : envelope.updated === true ? "update" : envelope.deleted === true ? "delete" : "";
  const action: OperationReceipt["action"] = ["create", "update", "delete"].includes(actionText) ? actionText as OperationReceipt["action"] : explicitFlag === "create" || explicitFlag === "update" || explicitFlag === "delete" ? explicitFlag : null;
  const hasOperationContext = action !== null || operation !== envelope || Object.hasOwn(envelope, "outcome");
  const status = !hasOperationContext ? "" : typeof operation.status === "string" ? operation.status.toLowerCase() : typeof operation.outcome === "string" ? operation.outcome.toLowerCase() : "";
  const failed = envelope.success === false || operation.success === false || Boolean(envelope.error) || Boolean(operation.error) ||
    (Array.isArray(envelope.errors) && envelope.errors.length > 0) || (object(envelope.errors) && Object.keys(envelope.errors).length > 0) ||
    (Array.isArray(operation.errors) && operation.errors.length > 0) || (object(operation.errors) && Object.keys(operation.errors).length > 0) || ["failed", "failure", "error", "rejected"].includes(status);
  const pending = ["pending", "accepted", "queued", "processing", "in_progress"].includes(status);
  const confirmed = Boolean(explicitFlag) || (action !== null && (operation.success === true || envelope.success === true || ["succeeded", "success", "completed", "confirmed"].includes(status)));
  return {
    action,
    outcome: failed ? "failed" : pending ? "pending" : confirmed ? "confirmed" : "unknown",
    message: descriptorText(operation.message ?? envelope.message),
  };
}
