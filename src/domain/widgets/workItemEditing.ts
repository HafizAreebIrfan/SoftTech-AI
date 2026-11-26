import type { WidgetAction, WidgetAudience, WidgetEditContract, WidgetEditField, WidgetEditIdentifier } from "../entities/GenericWidget";
import { extractSemanticRecords, inferRecordKind, semanticValue, type SemanticField } from "./recordSemantics";

const object = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const scalar = (value: unknown): value is string | number => typeof value === "string" || (typeof value === "number" && Number.isFinite(value));
const safePath = (path: string) => typeof path === "string" && path.length > 0 && path.length <= 200 && path.split(".").every((part) => /^[a-zA-Z0-9_-]+$/.test(part) && !["__proto__", "constructor", "prototype"].includes(part) && !/password|secret|token|authorization|cookie|credential|apikey/i.test(part));

export function readRecordPath(record: unknown, path: string, fields: SemanticField[] = []): unknown {
  if (!safePath(path) || fields.some((field) => field.hidden && ([field.path || field.key, field.key].some((hidden) => path === hidden || path.startsWith(`${hidden}.`)) || path.split(".").includes(field.key)))) return undefined;
  let value = record;
  for (const part of path.split(".")) {
    if (!object(value) || !Object.hasOwn(value, part)) return undefined;
    value = value[part];
  }
  return value;
}

export function bindRecordIdentifiers(record: unknown, identifiers: WidgetEditIdentifier[], fields: SemanticField[] = []): Record<string, string | number> | null {
  if (!Array.isArray(identifiers) || identifiers.length === 0 || identifiers.length > 6) return null;
  const args: Record<string, string | number> = {};
  for (const identifier of identifiers) {
    if (!object(identifier) || !safePath(identifier.inputName) || Object.hasOwn(args, identifier.inputName) || !Array.isArray(identifier.recordKeys) || identifier.recordKeys.length > 12) return null;
    const value = identifier.recordKeys.map((path) => readRecordPath(record, path, fields)).find((value) => scalar(value) && String(value).trim() !== "");
    if (!scalar(value)) return null;
    args[identifier.inputName] = value;
  }
  return args;
}

const roleKeys = {
  status: ["status", "state"],
  assignee: ["assignee", "assignedTo", "assignedUser"],
  description: ["description", "$description", "body"],
};

export function readEditValue(record: unknown, field: WidgetEditField, fields: SemanticField[] = []): unknown {
  const mappedFields = field.sourceKey ? fields.map((output) => {
    const path = output.path || output.key;
    const parts = path.split(".");
    const roleMapped = output.uiRole === field.role || (roleKeys[field.role] || []).includes(output.key);
    return !output.hidden && roleMapped && parts.length > 1 && /^(displayName|fullName|displayValue|name|text|label|title|username)$/i.test(parts[parts.length - 1])
      ? { ...output, path: parts.slice(0, -1).join(".") } : output;
  }) : fields;
  const raw = field.recordPath ? readRecordPath(record, field.recordPath, fields) : semanticValue(record, mappedFields, roleKeys[field.role] || [], [field.role], true);
  return field.sourceKey && raw !== null ? readRecordPath(raw, field.sourceKey, fields) : raw;
}

function plainDocument(value: unknown): boolean {
  let nodes = 0;
  let length = 0;
  const walk = (node: unknown, parent?: string): boolean => {
    if (!object(node) || ++nodes > 1000) return false;
    const type = String(node.type);
    const allowed = type === "doc" ? ["type", "version", "content"] : type === "paragraph" ? ["type", "content"] : type === "text" ? ["type", "text"] : ["type"];
    if (Object.keys(node).some((key) => !allowed.includes(key))) return false;
    if (!parent && type !== "doc") return false;
    if (parent === "doc" && type !== "paragraph") return false;
    if (parent === "paragraph" && !["text", "hardBreak"].includes(type)) return false;
    if (type === "text") {
      if (typeof node.text !== "string") return false;
      length += node.text.length;
      return length <= 16000;
    }
    if (type === "hardBreak") return true;
    return ["doc", "paragraph"].includes(type) && Array.isArray(node.content) && node.content.length <= 200 && node.content.every((child) => walk(child, type));
  };
  return walk(value);
}

function documentText(value: unknown): string {
  if (!plainDocument(value)) return "";
  const document = value as { content: Array<{ content: Array<{ type: string; text?: string }> }> };
  return document.content.map((paragraph) => paragraph.content.map((node) => node.type === "hardBreak" ? "\n" : node.text || "").join("")).join("\n");
}

export interface EditableWorkItemField {
  contract: WidgetEditField;
  initialValue: string;
}

export function getEditableWorkItemFields(record: unknown, action: WidgetAction | undefined, audience: WidgetAudience | undefined, fields: SemanticField[] = []): EditableWorkItemField[] {
  if (audience !== "admin" || typeof action?.tool !== "string" || !action.tool.trim() || action.enabled === false || !/^(update|edit|save|update_item)$/i.test(action.id) || !object(action.edit) ||
      !bindRecordIdentifiers(record, action.edit.identifiers, fields) || !Array.isArray(action.edit.fields) || action.edit.fields.length > 10) return [];
  return action.edit.fields.flatMap((field): EditableWorkItemField[] => {
    if (!object(field) || !Object.hasOwn(roleKeys, field.role) || !safePath(field.inputName) || (field.valuePath && !safePath(field.valuePath)) ||
        (field.recordPath && !safePath(field.recordPath)) || (field.sourceKey && !safePath(field.sourceKey)) ||
        action.edit!.fields.filter((candidate) => object(candidate) && (candidate.role === field.role || candidate.inputName === field.inputName)).length > 1) return [];
    const raw = readEditValue(record, field, fields);
    if (raw === undefined) return [];
    if (field.options) {
      if (!Array.isArray(field.options) || field.role === "description" || field.options.length === 0 || field.options.length > 100 ||
          field.options.some((option) => !object(option) || !scalar(option.value) || String(option.value).trim() === "" || String(option.value).length > 200 || typeof option.label !== "string" || !option.label.trim() || option.label.length > 200) ||
          new Set(field.options.map((option) => String(option.value))).size !== field.options.length) return [];
      const option = field.options.find((option) => scalar(raw) && String(option.value) === String(raw));
      return [{ contract: field, initialValue: option ? String(option.value) : "" }];
    }
    if (field.format === "text-document") {
      if (field.role !== "description" || (raw !== null && !plainDocument(raw)) ||
          (object(raw) && typeof raw.version === "number" && raw.version !== (field.documentVersion || 1))) return [];
      const value = raw === null ? "" : documentText(raw);
      return value.length <= 16000 ? [{ contract: field, initialValue: value }] : [];
    }
    if (field.format && !["text", "number"].includes(field.format)) return [];
    if (!scalar(raw) && raw !== null) return [];
    const initialValue = raw === null ? "" : String(raw);
    if (initialValue.length > (field.role === "description" ? 16000 : 500)) return [];
    return [{ contract: field, initialValue }];
  });
}

export function buildWorkItemUpdate(record: unknown, contract: WidgetEditContract, editable: EditableWorkItemField[], draft: Record<string, string>, fields: SemanticField[] = []) {
  const args: Record<string, unknown> | null = bindRecordIdentifiers(record, contract.identifiers, fields);
  if (!args) throw new Error("The returned record does not include the identifier this update requires.");
  const changed: WidgetEditField[] = [];
  for (const { contract: field, initialValue } of editable) {
    const value = draft[field.role] ?? initialValue;
    if (value === initialValue) continue;
    if (!contract.fields.includes(field) || !safePath(field.inputName) || (field.valuePath && !safePath(field.valuePath)) || Object.hasOwn(args, field.inputName)) throw new Error("This field does not have an unambiguous update mapping.");
    if (!value.trim()) throw new Error(`${field.label} cannot be cleared by this update tool.`);
    if (value.length > (field.role === "description" ? 16000 : 500)) throw new Error(`${field.label} is too long.`);
    let serialized: unknown = value;
    if (field.options) {
      const option = field.options.find((option) => String(option.value) === value);
      if (!option) throw new Error(`Choose a supported ${field.label.toLowerCase()} value.`);
      serialized = option.value;
    } else if (field.format === "number") {
      const number = Number(value);
      if (!Number.isFinite(number)) throw new Error(`${field.label} must be a number.`);
      serialized = number;
    } else if (field.format === "text-document") {
      serialized = { type: "doc", version: field.documentVersion || 1, content: value.split(/\r?\n/).map((text) => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] })) };
    }
    if (field.valuePath) {
      let nested: unknown = serialized;
      for (const key of field.valuePath.split(".").reverse()) nested = { [key]: nested };
      serialized = nested;
    }
    args[field.inputName] = serialized;
    changed.push(field);
  }
  return { args, changed };
}

export function findUpdatedWorkItem(value: unknown, original: unknown, contract: WidgetEditContract, fields: SemanticField[] = []): unknown | null {
  if (!object(value) || value.isError === true) return null;
  const identity = bindRecordIdentifiers(original, contract.identifiers, fields);
  if (!identity) return null;
  const content = object(value.structuredContent) ? value.structuredContent : value;
  const data = Object.hasOwn(content, "data") ? content.data : content;
  const candidates = extractSemanticRecords(data).filter((record) => inferRecordKind(record, fields) === "work-item" && (() => {
    const candidate = bindRecordIdentifiers(record, contract.identifiers, fields);
    return candidate && Object.entries(identity).every(([key, value]) => String(candidate[key]) === String(value));
  })());
  return candidates.length === 1 ? candidates[0] : null;
}

export function workItemChangesMatch(record: unknown, changed: WidgetEditField[], draft: Record<string, string>, fields: SemanticField[] = []): boolean {
  return changed.every((field) => {
    const actual = readEditValue(record, field, fields);
    const expected = draft[field.role];
    if (field.format === "text-document") return plainDocument(actual) && documentText(actual) === expected;
    if (field.format === "number") return scalar(actual) && Number(actual) === Number(expected);
    return scalar(actual) && String(actual) === expected;
  });
}

export function mergeReturnedRecord(original: unknown, returned: unknown): unknown {
  if (!object(original) || !object(returned)) return returned;
  const result = { ...original };
  for (const [key, value] of Object.entries(returned)) {
    if (!safePath(key)) continue;
    result[key] = object(result[key]) && object(value) ? mergeReturnedRecord(result[key], value) : value;
  }
  return result;
}
