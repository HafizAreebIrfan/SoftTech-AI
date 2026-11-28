import type { RegisteredSimulationTool } from "../../adapters/mcp/mcpClient";
import type { SavedApi } from "../../domain/company/companySnapshot";
import type { ApiBodyMode } from "../../types/apiBody.types";
import { isMultipartSimulationTool, readMultipartRunFields } from "./multipartRun";

interface JsonArgument { name: string; required: boolean }

export type SavedApiTestTool =
  | { bodyMode: "json"; name: string; fields: JsonArgument[] }
  | { bodyMode: "multipart"; name: string; descriptor: RegisteredSimulationTool };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

interface SavedField {
  key: string;
  name: string;
  dynamic: boolean;
  required: boolean;
  path: boolean;
}

// Saved rows can arrive in the legacy wrapped-array storage format. Keep only
// the names and requirements; never use saved values, defaults or descriptions.
function savedFields(value: unknown, depth = 0): SavedField[] {
  if (depth > 6) return [];
  if (Array.isArray(value)) return value.flatMap((entry) => savedFields(entry, depth + 1));
  if (typeof value === "string") {
    const text = value.trim();
    if (text.startsWith("[") || text.startsWith("{")) {
      try { return savedFields(JSON.parse(text), depth + 1); }
      catch { return []; }
    }
    return /^[\w.-]+$/.test(text) ? [{ key: text, name: text, dynamic: true, required: false, path: false }] : [];
  }
  if (!isRecord(value)) return [];
  const alias = typeof value.inputName === "string" ? value.inputName.trim() : "";
  const schemaKey = (typeof value.key === "string" ? value.key : alias).replace(/^\{|\}$/g, "").trim();
  const key = schemaKey.replace(/^:/, "").trim();
  if (!key) return [];

  let wrapped = value.value;
  if (typeof wrapped === "string" && wrapped.trimStart().startsWith("[")) {
    try { wrapped = JSON.parse(wrapped); } catch { /* A literal saved value is not an input definition. */ }
  }
  if (Array.isArray(wrapped) && wrapped.length && wrapped.every((row) => isRecord(row) && typeof row.key === "string" && row.key.length > 0)) {
    return savedFields(wrapped, depth + 1);
  }
  return [{ key, name: alias || schemaKey, dynamic: value.isDynamic !== false, required: value.required === true, path: value.location === "path" }];
}

const contextFields = new Set(["user_raw_prompt", "inferred_intent"]);

function standardFields(api: SavedApi, names: string[], required: Set<string>): JsonArgument[] | undefined {
  const allowed = new Set(names.filter((name) => !contextFields.has(name)));
  const params = savedFields(api.params);
  for (const field of [...params, ...savedFields(api.body)]) {
    if (field.dynamic && (field.required || field.path)) required.add(field.name);
  }

  let path = typeof api.endpoint === "string" ? api.endpoint.split("?", 1)[0] : "";
  try { path = decodeURIComponent(path); } catch { return; }
  const placeholders = new Set(Array.from(path.matchAll(/\{([^{}]+)\}|(?:^|\/):([\w-]+)/g), (match) => match[1] || match[2]));
  let unmapped = 0;
  for (const placeholder of placeholders) {
    const configured = params.filter((field) => field.key.toLowerCase() === placeholder.toLowerCase());
    if (configured.length) {
      for (const field of configured) {
        if (field.dynamic) required.add(field.name);
      }
    } else if (allowed.has(placeholder)) required.add(placeholder);
    else unmapped++;
  }
  // The descriptor can advertise `id` for one unmapped path slot. Require
  // the caller's value; never derive a destination identifier ourselves.
  if (unmapped === 1 && allowed.has("id")) required.add("id");
  else if (unmapped) return;
  if ([...required].some((name) => !allowed.has(name))) return;
  return [...allowed].map((name) => ({ name, required: required.has(name) }));
}

export function verifySavedApiTestTool(
  tools: RegisteredSimulationTool[], api: SavedApi, apiId: string, bodyMode: ApiBodyMode,
): SavedApiTestTool | undefined {
  const matches = tools.filter((tool) => tool._meta?.["softtech/apiId"] === apiId);
  if (matches.length !== 1) return;
  const [tool] = matches;
  if (tool._meta?.["softtech/apiTest"] !== true || !tool.name || tool.name !== tool.name.trim() || tool.name.length > 128 ||
      tools.some((other) => other !== tool && other.name === tool.name)) return;

  const metadataMode = tool._meta["softtech/bodyMode"];
  if (bodyMode === "multipart" ? !isMultipartSimulationTool(tool) : metadataMode !== undefined && metadataMode !== "json") return;
  const properties = tool.inputSchema?.properties === undefined ? {} : tool.inputSchema.properties;
  const required = tool.inputSchema?.required === undefined ? [] : tool.inputSchema.required;
  if (tool.inputSchema?.type !== "object" || !isRecord(properties) || !Array.isArray(required) ||
      required.some((name) => typeof name !== "string" || !Object.hasOwn(properties, name))) return;
  const fields = Object.entries(properties);
  if (fields.some(([name, field]) => !name.trim() || !isRecord(field))) return;

  if (bodyMode === "multipart") {
    const descriptor: RegisteredSimulationTool = {
      name: tool.name,
      inputSchema: { type: "object", properties: Object.fromEntries(fields.map(([name, field]) => [name, { type: field.type }])), required },
      _meta: {
        "softtech/bodyMode": metadataMode,
        "openai/fileParams": tool._meta["openai/fileParams"],
        "softtech/fileMaxBytes": tool._meta["softtech/fileMaxBytes"],
      },
    };
    if (readMultipartRunFields(descriptor)) return { bodyMode, name: tool.name, descriptor };
    return;
  }
  if (tool._meta["openai/fileParams"] !== undefined || tool._meta["softtech/fileMaxBytes"] !== undefined) return;
  const args = standardFields(api, fields.map(([name]) => name), new Set(required));
  if (args) return { bodyMode, name: tool.name, fields: args };
}

export function parseSavedApiTestArguments(text: string, fields: JsonArgument[]): { args: Record<string, unknown> } | { error: string } {
  let args: unknown;
  try { args = JSON.parse(text); }
  catch { return { error: "Enter a valid JSON object." }; }
  if (!isRecord(args)) return { error: "Enter a JSON object with the registered argument names as keys." };
  const names = new Set(fields.map(({ name }) => name));
  if (Object.keys(args).some((name) => !names.has(name))) return { error: "Use only the registered argument names, including their exact capitalization." };
  const missing = fields.find(({ name, required }) => required && (!Object.hasOwn(args, name) || args[name] === null ||
    typeof args[name] === "string" && !args[name].trim()));
  if (missing) return { error: `Enter a value for ${missing.name}.` };

  const pending = Object.values(args);
  while (pending.length) {
    const value = pending.pop();
    if (typeof value === "number" && !Number.isFinite(value)) return { error: "Use finite numbers in the JSON arguments." };
    if (value !== null && typeof value === "object") {
      for (const child of Object.values(value)) pending.push(child);
    }
  }
  return { args };
}
