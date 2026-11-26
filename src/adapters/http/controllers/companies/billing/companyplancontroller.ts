import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../../../../../infrastructure/middlewares/AuthMiddleware/authmiddleware";
import type { ICompanyRepository } from "../../../../../application/ports/companies/register/companyregisterrepository";
import { createCompanyRepository } from "../../../../persistence/mongo/companies/register/companyregisterrepository";
import {
  selectCompanyPlan, CompanyPlanSelectionError, validatePlanCompanyId,
} from "../../../../../application/useCases/company/billing/selectCompanyPlan";
import { PLAN_CATALOG, PLAN_CONTACT_LIMITS } from "../../../../../domain/plans/planCatalog";
import { sanitizeCompanyForClient } from "../../../../../domain/utils/sanitizeCompanyForClient";

export interface CompanyPlanControllerDependencies {
  repository: Pick<ICompanyRepository, "findById" | "updatePlanSelectionIfCurrent">;
  now?: () => Date;
}

export function createCompanyPlanControllers({ repository, now }: CompanyPlanControllerDependencies) {
  function getPlanCatalogController(_req: Request, res: Response): void {
    res.status(200).json({
      success: true,
      data: { currency: "USD", paymentProviderConfigured: false, contactLimits: PLAN_CONTACT_LIMITS, plans: PLAN_CATALOG },
    });
  }

  async function selectCompanyPlanController(req: AuthenticatedRequest, res: Response): Promise<void> {
    res.setHeader("Cache-Control", "no-store");
    try {
      if (!req.user || typeof req.user.id !== "string" || !req.user.id) {
        throw new CompanyPlanSelectionError(403, "Company access denied.");
      }
      const companyId = validatePlanCompanyId(req.params.companyId);
      if (req.user.role !== "admin" && (req.user.role !== "company" || req.user.id.toLowerCase() !== companyId)) {
        throw new CompanyPlanSelectionError(403, "Company access denied.");
      }
      const { company, result } = await selectCompanyPlan(repository, companyId, req.body, now);
      res.status(200).json({ success: true, data: sanitizeCompanyForClient(company), result });
    } catch (error) {
      if (error instanceof CompanyPlanSelectionError) {
        res.status(error.status).json({ success: false, message: error.message });
      } else {
        // Do not expose persistence errors, internal paths, or submitted contact data.
        res.status(500).json({ success: false, message: "Unable to save plan selection." });
      }
    }
  }

  return { getPlanCatalogController, selectCompanyPlanController };
}

const controllers = createCompanyPlanControllers({ repository: createCompanyRepository() });
export const getPlanCatalogController = controllers.getPlanCatalogController;
export const selectCompanyPlanController = controllers.selectCompanyPlanController;
