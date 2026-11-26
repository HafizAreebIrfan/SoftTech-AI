import { Request, Response, NextFunction } from "express";
import { createCompanyRepository } from "../../../persistence/mongo/companies/register/companyregisterrepository";
import {
  simulateCompanyTool,
  listCompanyMcpTools,
  SimulateCompanyToolResult,
} from "../../../../application/useCases/mcp/simulatecompanytool";

const companyRepository = createCompanyRepository();

export const toPublicSimulationData = (result: SimulateCompanyToolResult) => ({
  toolName: result.toolName,
  latencyMs: result.latencyMs,
  recordCount: result.recordCount,
  answer: result.answer,
  answerSource: result.answerSource,
  success: result.success,
  ...(result.error ? { error: result.error } : {}),
});

/**
 * POST /api/mcp-simulation/:companyId/simulate
 * Body: { toolName, prompt?, args? }
 *
 * Runs the company's registered MCP tool once through the real pipeline and
 * returns only the public conversational simulation projection. Raw MCP content,
 * tool arguments, upstream responses, and provider details stay server-side.
 */
export async function simulateMcpToolController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { companyId } = req.params;
    const { toolName, prompt, args } = req.body ?? {};

    const company = await companyRepository.findById(companyId as string);
    if (!company) {
      res.status(404).json({ success: false, error: "Company not found" });
      return;
    }

    const result = await simulateCompanyTool(company as any, {
      toolName,
      prompt,
      args,
    });

    // Deliberately enumerate the contract instead of forwarding the internal
    // use-case object. Future raw fields therefore cannot leak by accident.
    const publicData = toPublicSimulationData(result);

    res.status(200).json({
      success: result.success,
      data: publicData,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/mcp-simulation/:companyId/tools
 * The exact tools/list payload a real MCP client would receive.
 */
export async function listMcpToolsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { companyId } = req.params;

    const company = await companyRepository.findById(companyId as string);
    if (!company) {
      res.status(404).json({ success: false, error: "Company not found" });
      return;
    }

    const tools = await listCompanyMcpTools(company as any);

    res.status(200).json({
      success: true,
      data: tools,
    });
  } catch (error) {
    next(error);
  }
}
