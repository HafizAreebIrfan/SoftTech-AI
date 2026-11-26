import { Request, Response, NextFunction } from "express";
import { createCompanyRepository } from "../../../../persistence/mongo/companies/register/companyregisterrepository";
import { manageCompanyApi, ApiManagementError } from "../../../../../application/useCases/company/register/managecompanyapi";
import { sanitizeCompanyForClient } from "../../../../../domain/utils/sanitizeCompanyForClient";

const repository = createCompanyRepository();

export async function manageCompanyApiController(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const updated = await manageCompanyApi(repository, String(req.params.companyId), req.body);
    res.status(200).json({
      success: true,
      data: sanitizeCompanyForClient(updated),
      message: "API configuration saved. Reconnect existing MCP clients to load changed tool definitions.",
    });
  } catch (error) {
    if (error instanceof ApiManagementError) {
      res.status(error.status).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
}
