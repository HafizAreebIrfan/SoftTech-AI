import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { ListToolsResult } from "@modelcontextprotocol/sdk/types.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createCompanyMcpServer } from "../../../infrastructure/mcp/server/companymcpserver";
import { serverSimulationTextGenerator } from "../../../infrastructure/ai/simulationtextgenerator";
import { ICompany } from "../../../domain/types/company.types";
import {
  countSimulationRecords,
  generateSimulationAnswer,
  SimulationAnswerSource,
  SimulationTextGenerator,
  toPublicSimulationError,
} from "../../services/ai/simulationanswerservice";

export interface SimulateCompanyToolParams {
  toolName: string;
  /** The exact text the company typed into the simulation prompt box. */
  prompt?: string;
  /** Typed tool arguments (MCP inputSchema field names), optional. */
  args?: Record<string, unknown>;
  /** Wall-clock budget for the upstream API call (ms). */
  timeoutMs?: number;
}

/** The only simulation fields safe to project through the HTTP controller. */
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
  latencyMs: number;
  usedArgs: Record<string, unknown>;
  error?: string;
}

export interface SimulateCompanyToolDependencies {
  /** Injectable seam used by tests to assert exactly one MCP/upstream call. */
  executeTool?: (
    company: ICompany,
    params: SimulateCompanyToolParams,
  ) => Promise<CompanyToolExecutionResult>;
  /** Injectable seam keeps provider/network calls out of use-case tests. */
  generateText?: SimulationTextGenerator;
}

/**
 * Simulator defaults that mirror what an MCP client (ChatGPT / Claude) sends:
 * the raw prompt and a short intent summary, unless the caller already
 * supplied typed values for them.
 */
const buildSimulationArgs = (
  params: SimulateCompanyToolParams,
): Record<string, unknown> => {
  const args: Record<string, unknown> = { ...(params.args ?? {}) };
  const prompt = (params.prompt || "").trim();

  if (prompt) {
    if (args.user_raw_prompt === undefined || args.user_raw_prompt === null) {
      args.user_raw_prompt = params.prompt;
    }
    if (
      args.inferred_intent === undefined ||
      args.inferred_intent === null ||
      String(args.inferred_intent).trim() === ""
    ) {
      args.inferred_intent = prompt.slice(0, 40);
    }
  }

  return args;
};

const textOfContent = (content: any): string | undefined => {
  if (!Array.isArray(content)) return undefined;
  const text = content.find((c) => c && c.type === "text")?.text;
  return typeof text === "string" ? text : undefined;
};

/**
 * Executes a company's registered MCP tool through the EXACT same pipeline a
 * real MCP client would hit. This function owns the sole tools/call invocation;
 * answer generation consumes its in-memory result and never reruns the tool.
 */
const executeCompanyTool = async (
  company: ICompany,
  params: SimulateCompanyToolParams,
): Promise<CompanyToolExecutionResult> => {
  const startedAt = Date.now();
  const toolName = String(params.toolName || "").trim();

  if (!toolName) {
    return {
      success: false,
      isError: true,
      toolName: "",
      latencyMs: 0,
      usedArgs: {},
      error: "Tool name is required",
    };
  }

  const server = createCompanyMcpServer(company as unknown as ICompany);
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();

  // Intentionally NOT wrapping the invocation in mcpRequestContext.run():
  // without that store (and without extra.req) the executor falls back to the
  // credentials saved during registration — no caller Authorization header is
  // forwarded upstream.
  const client = new Client({
    name: "SoftTechDashboardSimulator",
    version: "1.0.0",
  });

  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);

    const usedArgs = buildSimulationArgs(params);
    const result = (await client.callTool(
      { name: toolName, arguments: usedArgs },
      undefined,
      { timeout: params.timeoutMs ?? 30_000 },
    )) as CallToolResultShape;

    const isError = Boolean(result?.isError);
    const textMessage = textOfContent(result?.content);

    return {
      success: !isError,
      isError,
      toolName,
      textMessage,
      structuredContent: result?.structuredContent,
      latencyMs: Date.now() - startedAt,
      usedArgs,
      error: isError
        ? textMessage || "Tool execution reported an error"
        : undefined,
    };
  } catch (error: any) {
    const message =
      error?.message ||
      (error?.code === -32002 ? "Unknown MCP tool" : "MCP simulation failed");
    return {
      success: false,
      isError: true,
      toolName,
      latencyMs: Date.now() - startedAt,
      usedArgs: buildSimulationArgs(params),
      error: message,
    };
  } finally {
    await Promise.allSettled([client.close(), server.close()]);
  }
};

/**
 * Runs one tool execution and turns the private result into a conversational,
 * public-safe simulation result. Raw MCP content and used arguments never leave
 * this use-case boundary.
 */
export const simulateCompanyTool = async (
  company: ICompany,
  params: SimulateCompanyToolParams,
  dependencies: SimulateCompanyToolDependencies = {},
): Promise<SimulateCompanyToolResult> => {
  const executeTool = dependencies.executeTool ?? executeCompanyTool;
  const generateText =
    dependencies.generateText ?? serverSimulationTextGenerator;
  const startedAt = Date.now();
  const requestedToolName = String(params.toolName || "").trim();

  let execution: CompanyToolExecutionResult;
  try {
    // Keep this as the only executor call in the orchestration path.
    execution = await executeTool(company, params);
  } catch {
    execution = {
      success: false,
      isError: true,
      toolName: requestedToolName,
      latencyMs: Date.now() - startedAt,
      usedArgs: {},
      error: "MCP simulation failed",
    };
  }

  const success = Boolean(execution.success && !execution.isError);
  const toolName = execution.toolName || requestedToolName;
  const recordCount = countSimulationRecords(
    execution.structuredContent,
    success,
  );
  const error = success
    ? undefined
    : toPublicSimulationError(execution.error);
  const generatedAnswer = await generateSimulationAnswer(
    {
      toolName,
      userPrompt: params.prompt,
      success,
      recordCount,
      textMessage: execution.textMessage,
      structuredContent: execution.structuredContent,
      error,
    },
    generateText,
  );

  return {
    toolName,
    latencyMs: Math.max(0, Number(execution.latencyMs) || 0),
    recordCount,
    answer: generatedAnswer.answer,
    answerSource: generatedAnswer.answerSource,
    success,
    ...(error ? { error } : {}),
  };
};

type CallToolResultShape = {
  isError?: boolean;
  content?: Array<{ type: string; text?: string }>;
  structuredContent?: unknown;
};

/**
 * Lists the actual registered MCP tools (name / description / inputSchema)
 * straight from a live in-process server — the same list ChatGPT or Claude
 * would receive from tools/list.
 */
export const listCompanyMcpTools = async (
  company: ICompany,
): Promise<ListToolsResult["tools"]> => {
  const server = createCompanyMcpServer(company as unknown as ICompany);
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  const client = new Client({
    name: "SoftTechDashboardSimulator",
    version: "1.0.0",
  });

  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const listing = await client.listTools();
    return listing.tools;
  } finally {
    await Promise.allSettled([client.close(), server.close()]);
  }
};
