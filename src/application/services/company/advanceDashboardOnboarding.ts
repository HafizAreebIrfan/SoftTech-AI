import { ICompanyRepository } from "../../../domain/interface/companyregisterrepository";

export const advanceDashboardOnboarding = async (
  repository: ICompanyRepository,
  companyId: string,
  requestedStep: number,
) => {
  const step = Math.floor(Number(requestedStep));
  if (!companyId) throw new Error("Company ID is required");
  if (!Number.isFinite(step) || step < 1 || step > 4) {
    throw new Error("Dashboard onboarding step must be between 1 and 4");
  }
  const company = await repository.findById(companyId);
  if (!company) throw new Error("Company not found");
  const current = Math.min(
    Math.max(Number(company.dashboardOnboardingStep || 1), 1),
    3,
  );
  const alreadyDone = company.isDashboardOnboardingDone === true;
  if (alreadyDone) {
    return {
      dashboardOnboardingStep: current,
      isDashboardOnboardingDone: true,
    };
  }
  // Only the current step may be retained, or the immediate next step unlocked.
  // Step 4 completes a company only after it has reached deployment (step 3).
  if (step > current + 1 || (step === 4 && current < 3)) {
    throw new Error(
      `Complete dashboard onboarding step ${current} before advancing`,
    );
  }
  if (step <= current) {
    return {
      dashboardOnboardingStep: current,
      isDashboardOnboardingDone: false,
    };
  }
  const updated = repository.advanceDashboardOnboarding
    ? await repository.advanceDashboardOnboarding(companyId, step)
    : await repository.update(companyId, {
        dashboardOnboardingStep: step >= 4 ? 3 : Math.max(current, step),
        ...(step >= 4
          ? { isDashboardOnboardingDone: true, onBoarding: false }
          : {}),
        updatedAt: new Date(),
      });
  if (!updated) throw new Error("Could not save onboarding progress");
  return {
    dashboardOnboardingStep: Number(
      updated.dashboardOnboardingStep || Math.min(step, 3),
    ),
    isDashboardOnboardingDone: Boolean(
      updated.isDashboardOnboardingDone || step >= 4,
    ),
  };
};
