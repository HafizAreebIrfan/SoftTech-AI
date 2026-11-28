import { Request, Response, NextFunction } from "express";
import { createCompanyRepository } from "../../../persistence/mongo/companies/register/companyregisterrepository";
import {
  simulateCompanyTool,
  listCompanyMcpTools,
  type SimulateCompanyToolParams,
  type SimulateCompanyToolResult,
} from "../../../../application/useCases/mcp/simulatecompanytool";
import { MultipartRequestError } from "../../../../infrastructure/mcp/tools/RegisterCompanyTools/multipartRequestFiles";
import { isSafeMultipartInputName, MAX_MULTIPART_FILE_BYTES, MAX_MULTIPART_FILES } from "../../../../domain/utils/multipartApiConfig";
import { isSimulationMultipart, parseSimulationUpload, readExpectedUpdatedAt, readSimulationTarget } from "./simulationUploadTransport";

const companyRepository = createCompanyRepository();
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export const toPublicSimulationData = (result: SimulateCompanyToolResult) => ({
  toolName: result.toolName,
  latencyMs: result.latencyMs,
  recordCount: result.recordCount,
  answer: result.answer,
  answerSource: result.answerSource,
  success: result.success,
  ...(result.error ? { error: result.error } : {}),
  ...(typeof result.httpStatus === "number" && Number.isInteger(result.httpStatus) &&
    result.httpStatus >= 100 && result.httpStatus <= 599 && { httpStatus: result.httpStatus }),
});

export function simulateMcpToolController(req: Request, res: Response, next: NextFunction): Promise<void> {
  return runMcpTool(req, res, next);
}

export function testMcpApiController(req: Request, res: Response, next: NextFunction): Promise<void> {
  return runMcpTool(req, res, next, "api-test");
}

/** Both actions use the same protected ingress and project only public simulation fields. */
async function runMcpTool(
  req: Request,
  res: Response,
  next: NextFunction,
  requiredMode?: SimulateCompanyToolParams["mode"],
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
      const body = req.body ?? {};
      const { toolName, prompt, args, mode, expectedApiId, expectedUpdatedAt } = body;
      if (Object.hasOwn(body, "files")) throw new MultipartRequestError("Use the file picker to provide files for this run.");
      if (requiredMode && (!isRecord(body) || Object.keys(body).some((key) =>
        !["toolName", "prompt", "args", "mode", "expectedApiId", "expectedUpdatedAt"].includes(key)))) {
        throw new MultipartRequestError("API testing accepts only the registered tool and its arguments.");
      }
      if ((toolName != null && (typeof toolName !== "string" || toolName.length > 128)) ||
          (prompt != null && typeof prompt !== "string") ||
          (args != null && !isRecord(args))) {
        throw new MultipartRequestError("Provide a tool name, a text prompt and an arguments object.");
      }
      params = { toolName, prompt, args, ...readSimulationTarget(mode, expectedApiId, expectedUpdatedAt) };
    }
    if (params.mode !== requiredMode) {
      throw new MultipartRequestError(requiredMode ? "API test mode is required." : "Use the API test action for this mode.");
    }

    const company = await companyRepository.findById(companyId as string);
    if (!company) {
      res.status(404).json({ success: false, error: "Company not found" });
      return;
    }

    if (!params.mode && params.expectedUpdatedAt !== undefined && (!company.updatedAt ||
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
    } else if (requiredMode) {
      res.status(500).json({ success: false, error: "The API test could not be completed." });
    } else if (multipart) {
      res.status(500).json({ success: false, error: "The simulation upload could not be completed." });
    } else {
      next(error);
    }
  }
}

type DashboardTool = Awaited<ReturnType<typeof listCompanyMcpTools>>[number];
const schemaTypes = new Set(["object", "array", "string", "number", "integer", "boolean", "null"]);

// Never forward arbitrary JSON schema keywords or descriptor metadata; descriptions
// and defaults may include registration values that are not dashboard test inputs.
function publicInputSchema(schema: unknown, depth = 0): Record<string, unknown> {
  if (!isRecord(schema) || depth > 8) return {};
  const result: Record<string, unknown> = {};
  if (typeof schema.type === "string" && schemaTypes.has(schema.type)) result.type = schema.type;
  if (isRecord(schema.properties)) {
    result.properties = Object.fromEntries(Object.entries(schema.properties).map(([name, property]) => [name, publicInputSchema(property, depth + 1)]));
    if (Array.isArray(schema.required)) result.required = schema.required.filter((name) => typeof name === "string" && Object.hasOwn(schema.properties as object, name));
  }
  for (const key of ["anyOf", "oneOf"] as const) {
    const variants = schema[key];
    if (Array.isArray(variants)) result[key] = variants.map((variant) => publicInputSchema(variant, depth + 1));
  }
  if (isRecord(schema.items)) result.items = publicInputSchema(schema.items, depth + 1);
  if (typeof schema.additionalProperties === "boolean") result.additionalProperties = schema.additionalProperties;
  return result;
}

const toDashboardTool = (tool: DashboardTool) => {
  const meta: Record<string, unknown> = {};
  const apiId = tool._meta?.["softtech/apiId"];
  const bodyMode = tool._meta?.["softtech/bodyMode"];
  if (typeof apiId === "string") meta["softtech/apiId"] = apiId;
  if (tool._meta?.["softtech/apiTest"] === true) meta["softtech/apiTest"] = true;
  if (bodyMode === "multipart" || bodyMode === "json") meta["softtech/bodyMode"] = bodyMode;
  if (bodyMode === "multipart") {
    const fileParams = tool._meta?.["openai/fileParams"];
    const limits = tool._meta?.["softtech/fileMaxBytes"];
    if (Array.isArray(fileParams) && fileParams.length <= MAX_MULTIPART_FILES && fileParams.every(isSafeMultipartInputName) && isRecord(limits)) {
      meta["openai/fileParams"] = fileParams;
      meta["softtech/fileMaxBytes"] = Object.fromEntries(fileParams.flatMap((name) => {
        const max = limits[name];
        return typeof max === "number" && Number.isSafeInteger(max) && max > 0 && max <= MAX_MULTIPART_FILE_BYTES ? [[name, max]] : [];
      }));
    }
  }
  const { readOnlyHint, destructiveHint } = tool.annotations ?? {};
  return {
    name: tool.name,
    ...(tool.title !== undefined && { title: tool.title }),
    inputSchema: { ...publicInputSchema(tool.inputSchema), type: "object" },
    ...(Object.keys(meta).length > 0 && { _meta: meta }),
    ...(typeof readOnlyHint === "boolean" || typeof destructiveHint === "boolean" ? {
      annotations: { ...(typeof readOnlyHint === "boolean" && { readOnlyHint }), ...(typeof destructiveHint === "boolean" && { destructiveHint }) },
    } : {}),
  };
};

/** GET /api/mcp-simulation/:companyId/tools returns a schema-only dashboard projection. */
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
      data: tools.map(toDashboardTool),
    });
  } catch (error) {
    if (error instanceof MultipartRequestError) res.status(error.status).json({ success: false, error: error.message });
    else next(error);
  }
}
