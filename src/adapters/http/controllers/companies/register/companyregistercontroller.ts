import { Request, Response, NextFunction } from "express";
import { createCompanyRepository } from "../../../../persistence/mongo/companies/register/companyregisterrepository";
import { registerCompanyInfo } from "../../../../../application/useCases/company/register/registercompanyinfo";
import {
  ApiConfigurationError,
  ApiDetailsConflictError,
  saveCompanyApiDetails,
  updateSingleApiUiSettings,
} from "../../../../../application/useCases/company/register/companyapidetails";
import { saveCompanyUiSelection } from "../../../../../application/useCases/company/register/companyuiselection";
import { analyzeSingleApi, DashboardSampleAnalysisError } from "../../../../../application/useCases/company/register/analyzecompanyapi";
import {
  type AuthenticatedRequest,
  authCookieOptions,
  refreshCookieOptions,
  createToken,
  createRefreshToken,
} from "../../../../../infrastructure/middlewares/AuthMiddleware/authmiddleware";
import { getAILogs } from "../../../../../infrastructure/mcp/schema_analyzer/ailogsgenerator";
import { sanitizeCompanyForClient } from "../../../../../domain/utils/sanitizeCompanyForClient";
import { advanceDashboardOnboarding } from "../../../../../application/useCases/company/onboarding/advanceDashboardOnboarding";

const companyRepository = createCompanyRepository();

function sendApiDetailsSaveError(req: AuthenticatedRequest, res: Response, error: unknown): void {
  if (error instanceof ApiConfigurationError) {
    // Admins may still manage other companies, but only the owner gets row issues.
    const isOwner = req.user?.id && req.user.id === req.params.companyId;
    res.status(error.status).json(isOwner
      ? { success: false, code: "API_CONFIGURATION_ERROR", message: error.message, issues: error.issues }
      : { success: false, message: "The API configuration could not be saved." });
    return;
  }
  if (error instanceof ApiDetailsConflictError) {
    res.status(409).json({ success: false, message: error.message });
    return;
  }
  // Database errors can include submitted values. Keep them out of the response.
  const dbError = error as { code?: number; name?: string } | undefined;
  if (dbError?.code === 11000) {
    res.status(409).json({ success: false, message: "The API details conflict with an existing configuration." });
  } else if (dbError?.name === "ValidationError") {
    res.status(422).json({ success: false, message: "The API details could not be validated." });
  } else if (dbError?.name === "CastError") {
    res.status(400).json({ success: false, message: "The API details could not be saved." });
  } else {
    res.status(500).json({ success: false, message: "The API details could not be saved." });
  }
}

export async function registerCompanyInfoController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await registerCompanyInfo(companyRepository, req.body);
    const userRole = (result as any).role || "company";
    const token = createToken(result._id, userRole);
    const refreshToken = createRefreshToken(result._id, userRole);
    res.cookie("jwt", token, authCookieOptions);
    res.cookie("refreshToken", refreshToken, refreshCookieOptions);

    const safeResult = sanitizeCompanyForClient(result);

    res.status(200).json({
      success: true,
      message: "Company info saved successfully",
      token,
      refreshToken,
      data: {
        ...safeResult,
        token,
        refreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function saveCompanyApiDetailsController(
  req: AuthenticatedRequest,
  res: Response,
  _next: NextFunction,
): Promise<void> {
  try {
    const { companyId } = req.params;
    const { apis } = req.body;

    // Validation
    if (!companyId) {
      res.status(400).json({
        success: false,
        message: "Company ID is missing. Please provide a valid company ID.",
      });
      return;
    }

    if (!apis || !Array.isArray(apis) || apis.length === 0) {
      res.status(422).json({
        success: false,
        message: "Please provide at least one API configuration.",
      });
      return;
    }

    // Check if company exists
    const existingCompany = await companyRepository.findById(companyId as string);
    if (!existingCompany) {
      res.status(404).json({
        success: false,
        message: "Company not found. Please complete signup first.",
      });
      return;
    }

    const result = await saveCompanyApiDetails(
      companyRepository,
      companyId as string,
      req.body,
    );

    res.status(200).json({
      success: true,
      message: "API details saved successfully",
      data: result ? sanitizeCompanyForClient(result) : result,
    });
  } catch (error) {
    sendApiDetailsSaveError(req, res, error);
  }
}

export async function updateCompanyApiUiSettingsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await updateSingleApiUiSettings(
      companyRepository,
      req.params.companyId as string,
      req.body,
    );

    res.status(200).json({
      success: true,
      message: "API UI settings updated successfully",
      data: result ? sanitizeCompanyForClient(result) : result,
    });
  } catch (error) {
    if (error instanceof ApiDetailsConflictError) res.status(409).json({ success: false, message: error.message });
    else next(error);
  }
}

export async function saveCompanyUiSelectionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { companyId } = req.params;
    const { uiPreference } = req.body;

    // Validation
    if (!companyId) {
      res.status(400).json({
        success: false,
        message: "Company ID is missing. Please provide a valid company ID.",
      });
      return;
    }

    if (!uiPreference) {
      res.status(422).json({
        success: false,
        message: "Please select a UI preference to continue.",
      });
      return;
    }

    // Check if company exists
    const existingCompany = await companyRepository.findById(companyId as string);
    if (!existingCompany) {
      res.status(404).json({
        success: false,
        message: "Company not found. Please complete signup first.",
      });
      return;
    }

    const result = await saveCompanyUiSelection(
      companyRepository,
      companyId as string,
      req.body,
    );

    const logintoken = result ? createToken((result as any)._id) : undefined;
    if (result && logintoken) {
      const userRole = (result as any).role || "company";
      const refreshToken = createRefreshToken((result as any)._id, userRole);
      res.cookie("jwt", logintoken, authCookieOptions);
      res.cookie("refreshToken", refreshToken, refreshCookieOptions);
    }

    res.status(200).json({
      success: true,
      message: "UI selection saved successfully",
      data: result ? sanitizeCompanyForClient(result) : result,
      token: logintoken,
    });
  } catch (error) {
    next(error);
  }
}

export async function getGeminiLogsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const logs = getAILogs();
    res.status(200).json({
      success: true,
      count: logs.length,
      logs,
    });
  } catch (error) {
    next(error);
  }
}

export async function analyzeSingleApiController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const companyId = req.params.companyId as string;
    const indexParam = req.params.apiIndex as string;
    const { sampleResponse, apiId, expectedUpdatedAt } = req.body || {};
    const apiIndex = (apiId === undefined && expectedUpdatedAt === undefined) || /^\d+$/.test(indexParam) ? parseInt(indexParam, 10) : NaN;

    const result = await analyzeSingleApi(
      companyRepository,
      companyId,
      apiIndex,
      sampleResponse,
      apiId,
      expectedUpdatedAt,
    );

    res.status(200).json({
      success: true,
      message: `API #${apiIndex + 1} analyzed successfully with AI`,
      data: result ? sanitizeCompanyForClient(result) : result,
    });
  } catch (error) {
    if (error instanceof ApiDetailsConflictError) res.status(409).json({ success: false, message: error.message });
    else if (error instanceof DashboardSampleAnalysisError) res.status(error.status).json({ success: false, message: error.message });
    else next(error);
  }
}

export async function getCompanyController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const company = await companyRepository.findById(req.params.companyId as string);
    if (!company) {
      res.status(404).json({ success: false, error: "Company not found" });
      return;
    }
    const sanitized: any = sanitizeCompanyForClient(company);
    res.status(200).json({ success: true, data: sanitized });
  } catch (error) {
    next(error);
  }
}

export async function updateCompanyApisController(
  req: AuthenticatedRequest,
  res: Response,
  _next: NextFunction,
): Promise<void> {
  try {
    const companyId = req.params.companyId as string;
    const { apis, googleMapsApiKey } = req.body;

    if (!companyId) {
      res.status(400).json({
        success: false,
        message: "Company ID is missing",
      });
      return;
    }

    if (!apis || !Array.isArray(apis)) {
      res.status(422).json({
        success: false,
        message: "apis must be an array",
      });
      return;
    }

    const updated = await saveCompanyApiDetails(companyRepository, companyId, {
      ...req.body,
      apis,
      googleMapsApiKey:
        req.body.googleMapsApiKey ?? req.body.MapsApiKey ?? googleMapsApiKey,
    });

    res.status(200).json({
      success: true,
      message: "API details updated successfully",
      data: updated ? sanitizeCompanyForClient(updated) : updated,
    });
  } catch (error) {
    sendApiDetailsSaveError(req, res, error);
  }
}

export async function updateCompanyOnboardingStepController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const companyId = req.params.companyId as string;
    const { step } = req.body;

    if (!companyId) {
      res.status(400).json({
        success: false,
        message: "Company ID is missing",
      });
      return;
    }

    const stepNumber = Number(step);
    try {
      const progress = await advanceDashboardOnboarding(
        companyRepository,
        companyId,
        stepNumber,
      );
      res.status(200).json({
        success: true,
        message: `Onboarding step saved (${stepNumber}).`,
        data: progress,
      });
    } catch (error: any) {
      const message = String(error?.message || "Could not save onboarding progress");
      const status = /not found/i.test(message) ? 404 : /between 1 and 4|required/i.test(message) ? 422 : 500;
      res.status(status).json({ success: false, message });
    }
  } catch (error) {
    next(error);
  }
}

export async function completeSignupOnboardingController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const companyId = req.params.companyId as string;

    if (!companyId) {
      res.status(400).json({
        success: false,
        message: "Company ID is missing",
      });
      return;
    }

    const existingCompany = await companyRepository.findById(companyId);
    if (!existingCompany) {
      res.status(404).json({
        success: false,
        message: "Company not found. Please complete signup first.",
      });
      return;
    }

    const updated = await companyRepository.update(companyId, {
      isSignupOnboardingDone: true,
      signupOnboardingStep: 3,
      updatedAt: new Date(),
    });

    if (!updated) {
      res.status(404).json({
        success: false,
        message: "Company not found. Please complete signup first.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Signup onboarding marked as complete.",
      data: sanitizeCompanyForClient({
        isSignupOnboardingDone: updated.isSignupOnboardingDone,
        signupOnboardingStep: updated.signupOnboardingStep,
        updatedAt: updated.updatedAt,
      }),
    });
  } catch (error) {
    next(error);
  }
}
