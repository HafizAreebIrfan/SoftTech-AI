import type { NextFunction, Request, Response } from "express";
import type { AuthenticatedRequest } from "../../../../infrastructure/middlewares/AuthMiddleware/authmiddleware";
import { CompanyModel } from "../../../persistence/models/companies/register/companyinfo";
import {
  buildOpenAiPluginPackage, previewOpenAiPluginPackage,
} from "../../../../application/useCases/openai/buildOpenAiPluginPackage";
import {
  OpenAiCompanyProjection, OpenAiDeploymentEnvironment, OpenAiExportError,
  parseOpenAiExportInput,
} from "../../../../application/useCases/openai/openAiPluginConfig";

import { OPENAI_AUTH_PROJECTION } from "../../../../application/useCases/openai/openAiMcpAuth";
import { OPENAI_REVIEW_PROJECTION } from "../../../../application/useCases/openai/openAiSubmissionGuide";

// Never load upstream credentials, request defaults, samples or complete API records for an export.
export const OPENAI_EXPORT_PROJECTION = Object.freeze({ _id: 0, mcpSlug: 1, ...OPENAI_AUTH_PROJECTION, ...OPENAI_REVIEW_PROJECTION } as const);
export function openAiPluginPackageHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
}
export interface OpenAiExportDependencies {
  loadCompany: (id: string) => Promise<OpenAiCompanyProjection | null>;
  environment: () => OpenAiDeploymentEnvironment;
}
export async function loadOpenAiExportCompany(id: string): Promise<OpenAiCompanyProjection | null> {
  return CompanyModel.findById(id, OPENAI_EXPORT_PROJECTION).lean();
}
const defaultDependencies: OpenAiExportDependencies = {
  loadCompany: loadOpenAiExportCompany,
  // These settings describe the MCP deployment, not its upstream company API clients.
  environment: () => ({
    publicBaseUrl: process.env.PUBLIC_BASE_URL,
    nodeEnv: process.env.NODE_ENV,
    port: process.env.PORT,
    authConfigJson: process.env.OPENAI_MCP_AUTH_CONFIG_JSON,
  }),
};

export function createOpenAiPluginPackageControllers(dependencies: OpenAiExportDependencies = defaultDependencies) {
  const handle = (download: boolean) => async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
      // Defense in depth; routes also reuse authenticateToken + requireCompanyOrAdmin.
      const companyId = req.params.companyId;
      if (!req.user) throw new OpenAiExportError(401, "AUTHENTICATION_REQUIRED", "Authentication required.");
      if (req.user.role !== "admin" && (req.user.role !== "company" || req.user.id !== companyId)) {
        throw new OpenAiExportError(403, "COMPANY_ACCESS_DENIED", "You do not have permission to export this company.");
      }
      if (typeof companyId !== "string" || !/^[a-fA-F0-9]{24}$/.test(companyId)) {
        throw new OpenAiExportError(400, "INVALID_COMPANY_ID", "A valid company ID is required.");
      }
      if (download && !req.is("application/json")) {
        throw new OpenAiExportError(415, "JSON_BODY_REQUIRED", "Supply public listing fields as application/json.");
      }
      const input = download ? parseOpenAiExportInput(req.body === undefined ? {} : req.body) : undefined;
      const company = await dependencies.loadCompany(companyId);
      if (!company) throw new OpenAiExportError(404, "COMPANY_NOT_FOUND", "Company not found.");
      const environment = dependencies.environment();
      if (!download) {
        res.status(200).json({ success: true, data: previewOpenAiPluginPackage(company, environment) });
        return;
      }
      const artifact = buildOpenAiPluginPackage(company, input, environment);
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="${artifact.filename}"`);
      res.setHeader("Content-Length", artifact.zip.length);
      res.status(200).send(artifact.zip);
    } catch (error) {
      const safe = error instanceof OpenAiExportError ? error : new OpenAiExportError(500, "OPENAI_EXPORT_FAILED", "Unable to prepare the OpenAI package.");
      res.status(safe.status).json({ success: false, error: safe.message, code: safe.code });
    }
  };
  return { preview: handle(false), download: handle(true) };
}
const controllers = createOpenAiPluginPackageControllers();
export const getOpenAiPluginPackageController = controllers.preview;
export const downloadOpenAiPluginPackageController = controllers.download;
