import { env } from "../../infrastructure/config/env";
import { get, HttpStatusError, post } from "../api/httpClient";

export interface RegisteredSimulationTool {
  name: string;
  title?: string;
  description?: string;
  inputSchema: {
    type: "object";
    properties?: Record<string, { description?: string; [key: string]: unknown }>;
    required?: string[];
  };
  _meta?: Record<string, unknown>;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean };
}

export interface McpExecutionResult {
  success: boolean;
  latencyMs: number;
  toolName: string;
  recordCount: number;
  answer: string;
  answerSource: "ai" | "fallback";
  error?: string;
  httpStatus?: number;
  requestStatus?: number;
}

export type McpToolCallParams = {
  companyId?: string;
  toolName: string;
  prompt: string;
  args?: Record<string, unknown>;
  files?: ReadonlyMap<string, File>;
} & (
  | { mode?: undefined; expectedApiId?: never; expectedUpdatedAt?: string }
  | { mode: "api-test"; expectedApiId: string; expectedUpdatedAt: string }
);

const getBaseUrl = (): string => {
  return env.isDev ? env.apiBaseUrlLocal : env.apiBaseUrl;
};

const simulationUrl = (companyId: string) => `${getBaseUrl()}/api/mcp-simulation/${encodeURIComponent(companyId)}`;

/** Protected GET only; never register, test, or call a tool to discover its schema. */
export async function listRegisteredSimulationTools(companyId: string, expectedUpdatedAt?: string): Promise<RegisteredSimulationTool[]> {
  if (!companyId.trim()) throw new Error("Sign in to load registered tools.");
  const query = expectedUpdatedAt ? `?expectedUpdatedAt=${encodeURIComponent(expectedUpdatedAt)}` : "";
  const response = await get(`${simulationUrl(companyId)}/tools${query}`, { silent: true, skipRedirect: true, statusOnly: true })
    .catch((error) => { throw new Error(error instanceof HttpStatusError && error.status === 409
      ? "The saved configuration changed. Reopen the test to load the current tool."
      : "The registered tools could not be loaded. Check your workspace session."); });
  if (response?.success !== true || !Array.isArray(response.data) || !response.data.every((tool: RegisteredSimulationTool) =>
    tool && typeof tool.name === "string" && tool.inputSchema?.type === "object")) {
    throw new Error("The registered tools could not be verified.");
  }
  return response.data;
}

/** The legacy JSON tool path supplies prompt context; multipart tools take explicit schema fields only. */
const buildToolArguments = (
  prompt: string,
  args?: Record<string, unknown>,
): Record<string, unknown> => ({
  user_raw_prompt: prompt,
  inferred_intent: prompt.slice(0, 40),
  ...(args || {}),
});

/**
 * Primary function: Executes a company's registered MCP tool through the
 * REAL backend pipeline via the protected simulation endpoint
 * (POST /api/mcp-simulation/:companyId/simulate). The backend spins up the
 * company's live MCP server in-process, invokes the exact registered tool
 * handler an MCP client (ChatGPT / Claude / Cursor) would hit, and injects
 * the credentials saved during registration server-side — so the browser
 * never needs (or receives) upstream API secrets, and no MCP slug matching
 * or CORS/session quirks can break the call.
 */
export const runLiveMcpSimulation = async (
  params: McpToolCallParams,
): Promise<McpExecutionResult> => {
  const startTime = Date.now();
  const apiTest = params.mode === "api-test";
  const toolArguments = apiTest || params.files !== undefined ? params.args ?? {} : buildToolArguments(params.prompt, params.args);

  const companyId = (params.companyId || "").trim();

  const emptyResult = (error: string): McpExecutionResult => ({
    success: false,
    latencyMs: 0,
    toolName: params.toolName,
    recordCount: 0,
    answer: error,
    answerSource: "fallback",
    error,
  });

  if (!companyId || !params.toolName) {
    return emptyResult(!params.toolName
      ? "No tool selected."
      : "Company session missing — please log in again to run the simulation.");
  }

  try {
    const control = {
      toolName: params.toolName, prompt: apiTest ? "" : params.prompt, args: toolArguments,
      ...(params.expectedUpdatedAt !== undefined && { expectedUpdatedAt: params.expectedUpdatedAt }),
      ...(apiTest && { mode: params.mode, expectedApiId: params.expectedApiId }),
    };
    let payload: FormData | typeof control = control;
    if (params.files !== undefined) {
      const form = new FormData();
      form.append("request", JSON.stringify(control));
      for (const [name, file] of params.files) {
        if (!(file instanceof File) || Object.hasOwn(toolArguments, name)) return emptyResult("Choose an actual file for each file input; do not also enter a file argument.");
        form.append(`file:${name}`, file);
      }
      payload = form;
    }
    const res = await post(`${simulationUrl(companyId)}/${apiTest ? "test" : "simulate"}`, payload, {
      silent: true, skipRedirect: true, noReplay: true,
      ...(params.files !== undefined && { headers: { "X-SoftTech-Upload": "1" } }),
    });

    const data = res?.data;
    if (typeof res?.success !== "boolean" || typeof data?.success !== "boolean" || data.success !== res.success ||
        typeof data.answer !== "string" || !data.answer.trim() || data.toolName !== params.toolName.trim() ||
        !["ai", "fallback"].includes(data.answerSource) || ((apiTest || params.files !== undefined) && data.answerSource !== "fallback")) {
      return emptyResult("The simulation outcome was not confirmed. Check the destination before sending it again.");
    }
    const error = typeof data.error === "string" ? data.error : "The simulation did not complete successfully.";
    return {
      success: data.success,
      latencyMs: Number.isFinite(data.latencyMs) ? Math.max(0, data.latencyMs) : Date.now() - startTime,
      toolName: data.toolName,
      recordCount: Number.isSafeInteger(data.recordCount) ? Math.max(0, data.recordCount) : 0,
      answer: data.answer,
      answerSource: data.answerSource,
      ...(apiTest && Number.isInteger(data.httpStatus) && data.httpStatus >= 100 && data.httpStatus <= 599 && { httpStatus: data.httpStatus }),
      ...(data.success ? {} : { error }),
    };
  } catch (cause) {
    const status = cause instanceof HttpStatusError ? cause.status : 0;
    const message = status === 202 ? "The request was accepted, but completion is not confirmed. Check the destination before sending it again."
      : status === 409 ? "The saved configuration changed. Refresh it before testing again."
      : status === 401 || status === 403 ? "Your session cannot run this tool. Sign in to the owning workspace."
      : status === 404 ? "The registered tool or workspace was not found. Refresh the tool list."
      : status === 413 ? "The selected files or request details exceed the upload limit."
      : status === 400 || status === 415 || status === 422 ? "The simulation request was rejected. Check the registered fields and choose the files again."
      : status === 429 ? "The simulation rate limit was reached. Wait before starting another run."
      : "The simulation outcome was not confirmed. Check the destination before sending it again.";
    return { ...emptyResult(message), latencyMs: Date.now() - startTime, ...(apiTest && status > 0 && { requestStatus: status }) };
  }
};
