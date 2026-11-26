import type { Response } from "express";
import { CompanyModel } from "../../../persistence/models/companies/register/companyinfo";
import type { AuthenticatedRequest } from "../../../../infrastructure/middlewares/AuthMiddleware/authmiddleware";
import { mapCompanyForAdmin } from "../../../../application/useCases/company/admin/companyAdminMapper";

export const COMPANY_STATUSES = ["draft", "ready-for-testing", "pending", "active", "published", "not_applied"] as const;
type CompanyStatus = typeof COMPANY_STATUSES[number];

class CompanyStatusValidationError extends Error {}

export function validateCompanyStatusRequest(companyId: unknown, body: unknown): CompanyStatus {
  if (typeof companyId !== "string" || companyId.length !== 24 || !/^[a-f\d]{24}$/i.test(companyId)) {
    throw new CompanyStatusValidationError("A valid company ID is required.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length !== 1 || !Object.hasOwn(body, "status")) {
    throw new CompanyStatusValidationError("Choose a supported company status.");
  }
  const status = (body as { status: unknown }).status;
  if (typeof status !== "string" || !COMPANY_STATUSES.includes(status as CompanyStatus)) {
    throw new CompanyStatusValidationError("Choose a supported company status.");
  }
  return status as CompanyStatus;
}

export function createUpdateCompanyStatusController(
  update: (id: string, status: string) => Promise<unknown> = async (id, status) => CompanyModel.findByIdAndUpdate(
    id,
    { $set: { status } },
    { returnDocument: "after", runValidators: true },
  ).lean(),
) {
  return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    if (!req.user) {
      res.status(401).json({ success: false, message: "Authentication required." });
      return;
    }
    if (req.user.role !== "admin") {
      res.status(403).json({ success: false, message: "Administrator access required." });
      return;
    }
    let status: CompanyStatus;
    try {
      status = validateCompanyStatusRequest(req.params.companyId, req.body);
    } catch (error) {
      res.status(422).json({
        success: false,
        message: error instanceof CompanyStatusValidationError ? error.message : "Choose a supported company status.",
      });
      return;
    }
    try {
      const updated = await update(String(req.params.companyId), status);
      if (!updated) {
        res.status(404).json({ success: false, message: "Company not found." });
        return;
      }
      res.status(200).json({
        success: true,
        data: mapCompanyForAdmin(updated),
        message: "Recorded company status updated. This does not publish a directory listing or change authentication.",
      });
    } catch {
      res.status(500).json({ success: false, message: "Could not save company status." });
    }
  };
}

export const updateCompanyStatusController = createUpdateCompanyStatusController();
