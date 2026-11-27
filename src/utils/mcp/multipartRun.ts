import type { RegisteredSimulationTool } from "../../adapters/mcp/mcpClient";

const maxFileBytes = 10_000_000;
const maxTotalBytes = 10_000_000;
const maxFiles = 4;
const inputPattern = /^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+|\[[a-zA-Z0-9_.-]*\])*$/;
const safeName = (name: unknown): name is string => typeof name === "string" && name.length <= 128 && inputPattern.test(name);
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

export const isMultipartSimulationTool = (tool: RegisteredSimulationTool): boolean => tool._meta?.["softtech/bodyMode"] === "multipart";

export function readMultipartRunFields(tool: RegisteredSimulationTool) {
  const properties = tool.inputSchema.properties ?? {};
  const fileNames = tool._meta?.["openai/fileParams"];
  const limits = tool._meta?.["softtech/fileMaxBytes"];
  if (!isMultipartSimulationTool(tool) || !Array.isArray(fileNames) || fileNames.length > maxFiles || !isRecord(limits)) return;
  const names = new Set<string>();
  for (const name of fileNames) {
    if (!safeName(name) || names.has(name) || !Object.hasOwn(properties, name) || !Object.hasOwn(limits, name)) return;
    const limit = limits[name];
    if (!Number.isSafeInteger(limit) || typeof limit !== "number" || limit < 1 || limit > maxFileBytes) return;
    names.add(name);
  }
  const required = new Set(tool.inputSchema.required ?? []);
  if (Object.keys(limits).length !== names.size || [...required].some((name) => !Object.hasOwn(properties, name))) return;
  const fields = Object.entries(properties);
  if (fields.some(([name, field]) => !safeName(name) || !isRecord(field) || (field.type === "object") !== names.has(name))) return;
  return fields.map(([name, field]) => ({
    name, required: required.has(name), description: typeof field.description === "string" ? field.description : undefined,
    maxBytes: names.has(name) ? limits[name] as number : undefined,
  }));
}

export function formatUploadLimit(bytes: number): string {
  if (bytes >= 1_000_000) return `${bytes / 1_000_000} MB`;
  if (bytes >= 1_000) return `${bytes / 1_000} KB`;
  return `${bytes} bytes`;
}

export function validateMultipartRun(tool: RegisteredSimulationTool, args: Record<string, string>, files: ReadonlyMap<string, File>): string | undefined {
  const fields = readMultipartRunFields(tool);
  if (!fields) return "The saved upload fields could not be verified. Reload the tool fields.";
  const byName = new Map(fields.map((field) => [field.name, field]));
  for (const [name, value] of Object.entries(args)) {
    const field = byName.get(name);
    if (!field || field.maxBytes !== undefined || typeof value !== "string") return "Enter values only for the registered text fields.";
    if (value.length > 16_000) return `${name} is too long.`;
  }
  let total = 0;
  for (const [name, file] of files) {
    const limit = byName.get(name)?.maxBytes;
    if (limit === undefined || !(file instanceof File)) return "Choose actual files only for the registered file fields.";
    if (file.size > limit) return `${name} exceeds its ${formatUploadLimit(limit)} limit. Choose a smaller file.`;
    total += file.size;
  }
  if (total > maxTotalBytes) return `The selected files exceed the ${formatUploadLimit(maxTotalBytes)} combined limit.`;
  for (const field of fields) {
    if (!field.required) continue;
    if (field.maxBytes !== undefined ? !files.has(field.name) : !Object.hasOwn(args, field.name) || !args[field.name].trim()) {
      return field.maxBytes !== undefined ? `Choose a file for ${field.name}.` : `Enter a value for ${field.name}.`;
    }
  }
}
