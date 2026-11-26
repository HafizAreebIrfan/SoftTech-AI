import type { BillingPeriod, PlanName } from "../../domain/plans/planCatalog";
import type { PlanPrice } from "../../adapters/api/companyPlanApi";

export interface PlanCatalogProps {
  billingPeriod: BillingPeriod;
  onBillingPeriodChange: (period: BillingPeriod) => void;
  onSelect: (plan: PlanName) => void;
  selectedPlan?: PlanName | null;
  currentPlan?: PlanName | null;
  mode?: "onboarding" | "review";
  prices?: PlanPrice[];
}
