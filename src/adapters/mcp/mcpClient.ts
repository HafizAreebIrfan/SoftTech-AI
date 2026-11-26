import { env } from "../../infrastructure/config/env";
import { post } from "../api/httpClient";

export interface McpExecutionResult {
  success: boolean;
  latencyMs: number;
  toolName: string;
  recordCount: number;
  answer: string;
  answerSource: "ai" | "fallback";
  error?: string;
}

export interface McpToolCallParams {
  companyId?: string;
  toolName: string;
  prompt: string;
  args?: Record<string, unknown>;
}

const getBaseUrl = (): string => {
  return env.isDev ? env.apiBaseUrlLocal : env.apiBaseUrl;
};

/**
 * Extracts key-value parameter pairs from tool query params or prompt text
 */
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
  const baseUrl = getBaseUrl();

  const toolArguments = buildToolArguments(params.prompt, params.args);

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
    const res = await post(
      `${baseUrl}/api/mcp-simulation/${encodeURIComponent(companyId)}/simulate`,
      {
        toolName: params.toolName,
        prompt: params.prompt,
        args: toolArguments,
      },
      { silent: true, skipRedirect: true },
    );

    const data = res?.data ?? {};
    const latencyMs = Number(data.latencyMs ?? Date.now() - startTime);
    const error = String(data.error || "The simulation did not complete successfully.");
    return {
      success: Boolean(res?.success && data.success),
      latencyMs,
      toolName: String(data.toolName || params.toolName),
      recordCount: Number(data.recordCount || 0),
      answer: String(data.answer || error),
      answerSource: data.answerSource === "ai" ? "ai" : "fallback",
      ...(res?.success && data.success ? {} : { error }),
    };
  } catch (simulationEndpointError: any) {
    console.warn("[MCP Client] Protected simulation endpoint failed:", simulationEndpointError);
    const error =
      "The secure MCP simulation could not be completed. No direct upstream retry was attempted. " +
      (simulationEndpointError?.message ? `(${simulationEndpointError.message})` : "");
    return {
      success: false,
      latencyMs: Date.now() - startTime,
      toolName: params.toolName,
      recordCount: 0,
      answer: error,
      answerSource: "fallback",
      error,
    };
  }
};
