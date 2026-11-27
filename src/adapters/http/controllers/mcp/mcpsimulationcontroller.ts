import { Request, Response, NextFunction } from "express";
import { createCompanyRepository } from "../../../persistence/mongo/companies/register/companyregisterrepository";
import {
  simulateCompanyTool,
  listCompanyMcpTools,
  type SimulateCompanyToolParams,
  type SimulateCompanyToolResult,
} from "../../../../application/useCases/mcp/simulatecompanytool";
import { MultipartRequestError } from "../../../../infrastructure/mcp/tools/RegisterCompanyTools/multipartRequestFiles";
import { isSimulationMultipart, parseSimulationUpload, readExpectedUpdatedAt } from "./simulationUploadTransport";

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
 * Body: { toolName, prompt?, args? }, or the same control data with request-local files.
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
  const contentType = req.get("Content-Type");
  const multipart = isSimulationMultipart(contentType);
  try {
    const { companyId } = req.params;
    let params: SimulateCompanyToolParams;
    if (multipart) {
      try {
        params = await parseSimulationUpload(req.body, contentType);
      } finally {
        req.body = undefined;
      }
    } else {
      const { toolName, prompt, args, expectedUpdatedAt } = req.body ?? {};
      if (Object.hasOwn(req.body ?? {}, "files")) throw new MultipartRequestError("Use the file picker to provide files for this run.");
      if ((toolName != null && (typeof toolName !== "string" || toolName.length > 128)) ||
          (prompt != null && typeof prompt !== "string") ||
          (args != null && (typeof args !== "object" || Array.isArray(args)))) {
        throw new MultipartRequestError("Provide a tool name, a text prompt and an arguments object.");
      }
      const revision = readExpectedUpdatedAt(expectedUpdatedAt);
      params = { toolName, prompt, args, ...(revision && { expectedUpdatedAt: revision }) };
    }

    const company = await companyRepository.findById(companyId as string);
    if (!company) {
      res.status(404).json({ success: false, error: "Company not found" });
      return;
    }

    if (params.expectedUpdatedAt !== undefined && (!company.updatedAt ||
        new Date(company.updatedAt).getTime() !== Date.parse(params.expectedUpdatedAt))) {
      res.status(409).json({ success: false, error: "The saved configuration changed. Refresh it before testing again." });
      return;
    }
    const result = await simulateCompanyTool(company, params);

    // Deliberately enumerate the contract instead of forwarding the internal
    // use-case object. Future raw fields therefore cannot leak by accident.
    const publicData = toPublicSimulationData(result);

    res.status(200).json({
      success: result.success,
      data: publicData,
    });
  } catch (error) {
    if (error instanceof MultipartRequestError) {
      res.status(error.status).json({ success: false, error: error.message });
    } else if (multipart) {
      res.status(500).json({ success: false, error: "The simulation upload could not be completed." });
    } else {
      next(error);
    }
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

    const revision = readExpectedUpdatedAt(req.query?.expectedUpdatedAt);
    if (revision && (!company.updatedAt || new Date(company.updatedAt).getTime() !== Date.parse(revision))) {
      res.status(409).json({ success: false, error: "The saved configuration changed. Refresh it before testing again." });
      return;
    }
    const tools = await listCompanyMcpTools(company);

    res.set("Cache-Control", "no-store").status(200).json({
      success: true,
      data: tools,
    });
  } catch (error) {
    if (error instanceof MultipartRequestError) res.status(error.status).json({ success: false, error: error.message });
    else next(error);
  }
}
