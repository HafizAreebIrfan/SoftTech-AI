import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { ListToolsResult } from "@modelcontextprotocol/sdk/types.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createCompanyMcpServer } from "../../../infrastructure/mcp/server/companymcpserver";
import {
  dashboardFileReferences,
  MultipartRequestError,
  withRequestUploadFiles,
} from "../../../infrastructure/mcp/tools/RegisterCompanyTools/multipartRequestFiles";
import {
  isSafeMultipartInputName,
  MAX_MULTIPART_FILE_BYTES,
  MAX_MULTIPART_FILES,
  MAX_MULTIPART_TOTAL_BYTES,
} from "../../../domain/utils/multipartApiConfig";
import { serverSimulationTextGenerator } from "../../../infrastructure/ai/simulationtextgenerator";
import type { ICompany } from "../../../domain/types/company.types";
import {
  countSimulationRecords,
  generateSimulationAnswer,
  SimulationAnswerSource,
  SimulationTextGenerator,
  toPublicSimulationError,
} from "../../services/ai/simulationanswerservice";

export interface SimulateCompanyToolParams {
  toolName: string;
  prompt?: string;
  args?: Record<string, unknown>;
  /** Request-local browser files, not JSON arguments. An empty map is a valid upload envelope. */
  files?: ReadonlyMap<string, File>;
  /** Checked against the same company snapshot used to construct the MCP server. */
  expectedUpdatedAt?: string;
  timeoutMs?: number;
}

export interface SimulateCompanyToolResult {
  toolName: string;
  latencyMs: number;
  recordCount: number;
  answer: string;
  answerSource: SimulationAnswerSource;
  success: boolean;
  error?: string;
}

interface CompanyToolExecutionResult {
  success: boolean;
  isError: boolean;
  toolName: string;
  textMessage?: string;
  structuredContent?: unknown;
  /** Only an allowlisted receipt status leaves the multipart execution path. */
  multipart?: { httpStatus?: number };
  latencyMs: number;
  error?: string;
}

export interface SimulateCompanyToolDependencies {
  executeTool?: (company: ICompany, params: SimulateCompanyToolParams) => Promise<CompanyToolExecutionResult>;
  generateText?: SimulationTextGenerator;
}

const buildSimulationArgs = (params: SimulateCompanyToolParams): Record<string, unknown> => {
  const args = { ...params.args };
  const prompt = (params.prompt || "").trim();
  if (prompt) {
    args.user_raw_prompt ??= params.prompt;
    if (args.inferred_intent == null || String(args.inferred_intent).trim() === "") {
      args.inferred_intent = prompt.slice(0, 40);
    }
  }
  return args;
};

type RegisteredTool = ListToolsResult["tools"][number];
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

// File references belong to authenticated MCP clients, not dashboard JSON. Also
// catch references nested in legacy JSON arguments without restricting normal JSON shapes.
function containsFileReference(args: Record<string, unknown>): boolean {
  const pending: unknown[] = [args];
  while (pending.length) {
    const value = pending.pop();
    if (value === null || typeof value !== "object") continue;
    if (Object.hasOwn(value, "download_url") && Object.hasOwn(value, "file_id")) return true;
    for (const child of Object.values(value)) if (child !== null && typeof child === "object") pending.push(child);
  }
  return false;
}

const isFileSchema = (schema: unknown): boolean => isRecord(schema) && schema.type === "object" &&
  isRecord(schema.properties) && Object.hasOwn(schema.properties, "file_id") && Object.hasOwn(schema.properties, "download_url");

function multipartArguments(tool: RegisteredTool, args: Record<string, unknown>, files: ReadonlyMap<string, File>) {
  const properties = tool.inputSchema.properties ?? {};
  const names = tool._meta?.["openai/fileParams"];
  const limits = tool._meta?.["softtech/fileMaxBytes"];
  const invalidDescriptor = () => new MultipartRequestError("The registered upload fields could not be verified. Refresh the tool configuration.");
  if (!Array.isArray(names) || names.length > MAX_MULTIPART_FILES || !isRecord(limits)) throw invalidDescriptor();
  const fileNames = new Set<string>();
  for (const name of names) {
    if (!isSafeMultipartInputName(name) || name !== name.trim() || fileNames.has(name) || !Object.hasOwn(properties, name)) throw invalidDescriptor();
    const schema = properties[name];
    const limit = limits[name];
    if (!isFileSchema(schema) || !Object.hasOwn(limits, name) || typeof limit !== "number" ||
        !Number.isSafeInteger(limit) || limit < 1 || limit > MAX_MULTIPART_FILE_BYTES) throw invalidDescriptor();
    fileNames.add(name);
  }
  if (Object.keys(limits).some((name) => !fileNames.has(name)) ||
      Object.entries(properties).some(([name, schema]) => isFileSchema(schema) && !fileNames.has(name))) throw invalidDescriptor();
  for (const [name, value] of Object.entries(args)) {
    // Never overwrite or honor a filename, presentation value or remote/local reference in JSON.
    if (fileNames.has(name)) throw new MultipartRequestError("Choose files with the file picker, not in the arguments object.");
    if (!isSafeMultipartInputName(name) || !Object.hasOwn(properties, name)) throw new MultipartRequestError("The request includes an unknown upload argument.");
    if (!(typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value)))) {
      throw new MultipartRequestError("Upload arguments other than files must be text, numbers or booleans.");
    }
  }
  let total = 0;
  for (const [name, file] of files) {
    if (!fileNames.has(name) || !(file instanceof File)) throw new MultipartRequestError("Provide actual files only for the registered file inputs.");
    if (file.size > (limits[name] as number) || (total += file.size) > MAX_MULTIPART_TOTAL_BYTES) {
      throw new MultipartRequestError("The selected files exceed the registered upload size limit.", 413);
    }
  }
  for (const name of tool.inputSchema.required ?? []) {
    if (fileNames.has(name) ? !files.has(name) : !Object.hasOwn(args, name) || String(args[name]).trim() === "") {
      throw new MultipartRequestError("Provide all required files and destination fields before running this tool.");
    }
  }
  return { ...args, ...dashboardFileReferences(files) };
}

const receiptStatus = (structuredContent: unknown): number | undefined => {
  const data = isRecord(structuredContent) && structuredContent.data;
  const status = isRecord(data) && data.httpStatus;
  return typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599 ? status : undefined;
};

/** Both discovery and execution use the real, freshly registered in-process MCP server. */
async function withSimulationClient<T>(company: ICompany, run: (client: Client) => Promise<T>): Promise<T> {
  const server = createCompanyMcpServer(company);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "SoftTechDashboardSimulator", version: "1.0.0" });
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    return await run(client);
  } finally {
    await Promise.allSettled([client.close(), server.close()]);
  }
}

async function executeCompanyTool(company: ICompany, params: SimulateCompanyToolParams): Promise<CompanyToolExecutionResult> {
  const startedAt = Date.now();
  const toolName = String(params.toolName || "").trim();
  const resultBase = () => ({ toolName, latencyMs: Date.now() - startedAt });
  if (!toolName) return { ...resultBase(), success: false, isError: true, error: "Tool name is required" };
  const companyId = String(company._id || company.id || "");
  if (!companyId) throw new MultipartRequestError("A verified workspace is required for simulation.", 403);

  return withSimulationClient(company, async (client) => {
    const { tools } = await client.listTools();
    const [tool, duplicate] = tools.filter((entry) => entry.name === toolName);
    if (!tool || duplicate) {
      if (params.files !== undefined) throw new MultipartRequestError("The selected MCP tool was not found.", 404);
      return { ...resultBase(), success: false, isError: true, error: "The selected MCP tool was not found." };
    }
    const multipart = tool._meta?.["softtech/bodyMode"] === "multipart";
    const files = params.files ?? new Map<string, File>();
    if (!multipart && (params.files !== undefined || tool._meta?.["openai/fileParams"] !== undefined ||
        tool._meta?.["softtech/fileMaxBytes"] !== undefined || containsFileReference(params.args ?? {}))) {
      throw new MultipartRequestError("Files and file references are not accepted by this tool.");
    }
    const args = multipart ? multipartArguments(tool, params.args ?? {}, files) : buildSimulationArgs(params);
    // The workspace grant and handles live only around this one tools/call. Even a
    // dashboard JSON call gets an empty local scope, never a remote-file resolver.
    let result: Awaited<ReturnType<Client["callTool"]>>;
    try {
      result = await withRequestUploadFiles(companyId, files, () => client.callTool(
        { name: toolName, arguments: args }, undefined, { timeout: params.timeoutMs ?? 30_000 },
      ));
    } catch (error) {
      if (!multipart || error instanceof MultipartRequestError) throw error;
      // A lost receipt is not proof the action failed. This also applies to a
      // JSON request for a multipart action with no required files.
      return { ...resultBase(), isError: true, success: false, multipart: {} };
    }
    const isError = Boolean(result.isError);
    if (multipart) return { ...resultBase(), isError, success: !isError, multipart: { httpStatus: receiptStatus(result.structuredContent) } };

    const text = Array.isArray(result.content) ? result.content.find((item) => item?.type === "text")?.text : undefined;
    const textMessage = typeof text === "string" ? text : undefined;
    return { ...resultBase(), success: !isError, isError, textMessage, structuredContent: result.structuredContent, error: isError ? textMessage : undefined };
  });
}

export const simulateCompanyTool = async (
  company: ICompany,
  params: SimulateCompanyToolParams,
  dependencies: SimulateCompanyToolDependencies = {},
): Promise<SimulateCompanyToolResult> => {
  const executeTool = dependencies.executeTool ?? executeCompanyTool;
  const startedAt = Date.now();
  let execution: CompanyToolExecutionResult;
  try {
    execution = await executeTool(company, params);
  } catch (error) {
    // Validation is a public, bounded 4xx, not a tool result or an AI prompt.
    if (error instanceof MultipartRequestError) throw error;
    execution = {
      success: false, isError: true, toolName: String(params.toolName || "").trim(), latencyMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : "MCP simulation failed",
    };
  }
  const toolName = execution.toolName;
  const latencyMs = Math.max(0, Number(execution.latencyMs) || 0);
  if (execution.multipart || params.files !== undefined) {
    const status = execution.multipart?.httpStatus;
    const success = !!(execution.success && !execution.isError && status && status >= 200 && status < 300 && status !== 202);
    const answer = success ? `The registered action completed (HTTP ${status}).` : status === 202
      ? "The destination accepted the request (HTTP 202), but completion is not confirmed. Check the destination before sending it again."
      : "The upload was not confirmed. Check the destination before sending it again.";
    return { toolName, latencyMs, recordCount: 0, answer, answerSource: "fallback", success, ...(!success && { error: answer }) };
  }
  const success = Boolean(execution.success && !execution.isError);
  const recordCount = countSimulationRecords(execution.structuredContent, success);
  const error = success ? undefined : toPublicSimulationError(execution.error);
  const generatedAnswer = await generateSimulationAnswer({
    toolName, userPrompt: params.prompt, success, recordCount, textMessage: execution.textMessage,
    structuredContent: execution.structuredContent, error,
  }, dependencies.generateText ?? serverSimulationTextGenerator);
  return { toolName, latencyMs, recordCount, ...generatedAnswer, success, ...(error && { error }) };
};

export const listCompanyMcpTools = (company: ICompany): Promise<ListToolsResult["tools"]> =>
  withSimulationClient(company, async (client) => (await client.listTools()).tools);
