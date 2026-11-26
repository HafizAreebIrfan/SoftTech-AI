import { sanitizeCompanyForClient } from "../../../../domain/utils/sanitizeCompanyForClient";

const dateString = (value: unknown): string | null => {
  const date = value instanceof Date
    ? value
    : typeof value === "string" || typeof value === "number"
      ? new Date(value)
      : null;
  return date && Number.isFinite(date.getTime()) ? date.toISOString() : null;
};

export function mapCompanyForAdmin(value: any) {
  const source = value && typeof value.toObject === "function" ? value.toObject() : value;
  const company = sanitizeCompanyForClient({
    ...source,
    createdAt: dateString(source?.createdAt),
    updatedAt: dateString(source?.updatedAt),
    planActivatedAt: dateString(source?.planActivatedAt),
  });
  const id = company._id || company.id || null;
  const apis = Array.isArray(company.apis) ? company.apis : null;
  return {
    id,
    _id: id,
    companyName: company.companyName || null,
    name: company.companyName || null,
    owner: company.owner || null,
    registrationDate: dateString(company.createdAt),
    createdAt: dateString(company.createdAt),
    updatedAt: dateString(company.updatedAt),
    plan: company.currentPlan || null,
    currentPlan: company.currentPlan || null,
    planStatus: company.planStatus || null,
    planSelection: company.planSelection || null,
    currentBillingPeriod: company.currentBillingPeriod || null,
    planActivatedAt: dateString(company.planActivatedAt),
    status: company.status || null,
    actionUrl: id ? `/api/admin/dashboard/${id}` : null,
    email: company.email || null,
    apis,
    apisCount: apis ? apis.length : null,
    apiCount: apis ? apis.length : null,
    role: company.role || null,
    ui: company.uiPreference && typeof company.uiPreference === "object" ? company.uiPreference : company.ui || null,
    phone: company.phone || null,
    mcpSlug: company.mcpSlug || null,
    totalSpent: typeof company.totalSpent === "number" && Number.isFinite(company.totalSpent) ? company.totalSpent : null,
    onBoarding: typeof company.onBoarding === "boolean" ? company.onBoarding : null,
    onboardingStep: company.onboardingStep ?? null,
    signupOnboardingStep: company.signupOnboardingStep ?? null,
    isSignupOnboardingDone: typeof company.isSignupOnboardingDone === "boolean" ? company.isSignupOnboardingDone : null,
    dashboardOnboardingStep: company.dashboardOnboardingStep ?? null,
    isDashboardOnboardingDone: typeof company.isDashboardOnboardingDone === "boolean" ? company.isDashboardOnboardingDone : null,
  };
}
