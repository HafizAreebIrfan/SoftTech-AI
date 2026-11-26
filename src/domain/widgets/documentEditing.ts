import type { WidgetAction, WidgetAudience, WidgetDocumentEditContract } from "../entities/GenericWidget";
import { extractSemanticRecords, readToolOperationReceipt, semanticValue, type SemanticField } from "./recordSemantics";
import { bindRecordIdentifiers, mergeReturnedRecord, readRecordPath } from "./workItemEditing";
import { DOCUMENT_MAX_LENGTH } from "./documentContent";

const object = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const scalar = (value: unknown): value is string | number => typeof value === "string" || (typeof value === "number" && Number.isFinite(value));
const safe = (path: string) => typeof path === "string" && path.length > 0 && path.length <= 200 && path.split(".").every((part) => /^[a-zA-Z0-9_-]+$/.test(part) && !["__proto__", "constructor", "prototype"].includes(part) && !/password|secret|token|authorization|cookie|credential|apikey/i.test(part));

export function readDocumentEditBody(record: unknown, contract: WidgetDocumentEditContract, fields: SemanticField[] = []): string | null {
  let value = contract.body.recordPath ? readRecordPath(record, contract.body.recordPath, fields) : semanticValue(record, fields, ["body", "content", "documentBody"], [], true);
  if (object(value)) {
    if (contract.body.representation && object(value[contract.body.representation])) value = value[contract.body.representation];
    if (!contract.body.recordPath) {
      for (const path of ["body.storage.value", "content.storage.value", "body.value", "content.value", "documentBody.value"]) {
        const text = readRecordPath(record, path, fields);
        if (typeof text === "string" && text.length <= DOCUMENT_MAX_LENGTH) return text;
      }
    }
    if (object(value) && typeof value.value === "string") value = value.value;
  }
  return typeof value === "string" && value.length <= DOCUMENT_MAX_LENGTH ? value : null;
}

export function canEditDocument(record: unknown, action: WidgetAction | undefined, audience: WidgetAudience | undefined, fields: SemanticField[] = []): boolean {
  const contract = action?.documentEdit;
  if (audience !== "admin" || action?.enabled === false || typeof action?.tool !== "string" || !/^(update|edit|update_item)$/i.test(action.id) || !contract ||
      !safe(contract.body?.inputName) || (contract.body.recordPath && !safe(contract.body.recordPath)) || (contract.body.valuePath && !safe(contract.body.valuePath)) ||
      !["html", "text"].includes(contract.body.format) || !bindRecordIdentifiers(record, contract.identifiers, fields) || !Array.isArray(contract.bindings) || contract.bindings.length > 10) return false;
  if (contract.body.representationPath && (!safe(contract.body.representationPath) || contract.body.representationPath.includes(".") || typeof contract.body.representation !== "string")) return false;
  if (contract.refresh?.arguments && Object.entries(contract.refresh.arguments).some(([key, value]) => !safe(key) || !["string", "number", "boolean"].includes(typeof value))) return false;
  if (readDocumentEditBody(record, contract, fields) === null) return false;
  const inputs = new Set<string>([contract.body.inputName]);
  for (const binding of contract.bindings) {
    if (!object(binding) || !safe(binding.inputName) || inputs.has(binding.inputName) || !Array.isArray(binding.recordKeys) || binding.recordKeys.some((path) => !safe(path)) || (binding.valuePath && !safe(binding.valuePath))) return false;
    inputs.add(binding.inputName);
    const value = binding.recordKeys.map((path) => readRecordPath(record, path, fields)).find(scalar);
    if (!scalar(value) || !["identifier", "title", "status", "version"].includes(binding.role) || (binding.role === "version" && (!Number.isSafeInteger(Number(value)) || Number(value) < 1 || binding.increment !== 1))) return false;
    if (binding.role === "status" && contract.bindings.some((binding) => binding.role === "version") && String(value).toLowerCase() !== "current") return false;
  }
  return true;
}

function nestedValue(path: string | undefined, value: unknown): unknown {
  if (!path) return value;
  if (!safe(path)) throw new Error("This document input has an unsafe field mapping.");
  let result = value;
  for (const key of path.split(".").reverse()) result = { [key]: result };
  return result;
}

export function buildDocumentUpdate(record: unknown, contract: WidgetDocumentEditContract, html: string, fields: SemanticField[] = []): Record<string, unknown> {
  const args: Record<string, unknown> | null = bindRecordIdentifiers(record, contract.identifiers, fields);
  if (!args || !safe(contract.body.inputName) || html.length > DOCUMENT_MAX_LENGTH || !html.trim()) throw new Error("The document identifier or edited content is invalid.");
  const body = nestedValue(contract.body.valuePath, html);
  if (contract.body.representationPath) {
    if (!object(body) || !safe(contract.body.representationPath) || !contract.body.representation || contract.body.representationPath.includes(".")) throw new Error("The document representation is not supported by this editor.");
    body[contract.body.representationPath] = contract.body.representation;
  }
  if (Object.hasOwn(args, contract.body.inputName)) throw new Error("Document fields have an ambiguous identifier mapping.");
  args[contract.body.inputName] = body;
  for (const binding of contract.bindings) {
    const value = binding.recordKeys.map((path) => readRecordPath(record, path, fields)).find(scalar);
    if (!scalar(value)) throw new Error("The current document is missing a required update value.");
    const result = binding.role === "version" ? Number(value) + Number(binding.increment) : value;
    if (binding.role === "version" && (!Number.isSafeInteger(result) || Number(value) < 1 || binding.increment !== 1)) throw new Error("Read the current document version before saving.");
    if (!safe(binding.inputName)) throw new Error("This document input has an unsafe field mapping.");
    if (Object.hasOwn(args, binding.inputName) && String(args[binding.inputName]) !== String(result)) throw new Error("Document identifiers do not match.");
    args[binding.inputName] = nestedValue(binding.valuePath, result);
  }
  return args;
}

export function findReturnedDocument(result: unknown, original: unknown, contract: WidgetDocumentEditContract, fields: SemanticField[] = []): unknown | null {
  if (!object(result) || readToolOperationReceipt(result).outcome === "failed") return null;
  const identity = bindRecordIdentifiers(original, contract.identifiers, fields);
  if (!identity) return null;
  const content = object(result.structuredContent) ? result.structuredContent : result;
  const data = Object.hasOwn(content, "data") ? content.data : content;
  const candidates = extractSemanticRecords(data).filter((record) => {
    const candidate = bindRecordIdentifiers(record, contract.identifiers, fields);
    return candidate && Object.entries(identity).every(([key, value]) => String(candidate[key]) === String(value)) && readDocumentEditBody(record, contract, fields) !== null &&
      contract.bindings.every((binding) => binding.recordKeys.some((path) => scalar(readRecordPath(record, path, fields))));
  });
  return candidates.length === 1 ? mergeReturnedRecord(original, candidates[0]) : null;
}

export function sameDocumentVersion(original: unknown, current: unknown, contract: WidgetDocumentEditContract, fields: SemanticField[] = []): boolean {
  return contract.bindings.filter((binding) => binding.role === "version").every((binding) => {
    const oldValue = binding.recordKeys.map((path) => readRecordPath(original, path, fields)).find(scalar);
    const newValue = binding.recordKeys.map((path) => readRecordPath(current, path, fields)).find(scalar);
    return oldValue !== undefined && newValue !== undefined && Number(oldValue) === Number(newValue);
  });
}
