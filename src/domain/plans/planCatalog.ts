export const PLAN_NAMES = ["Starter", "Neural Pro", "Enterprise"] as const;
export const BILLING_PERIODS = ["monthly", "annual"] as const;
export const PLAN_SELECTION_STATUSES = ["pending_payment", "pending_quote", "active", "pending_change"] as const;
export type PlanName = (typeof PLAN_NAMES)[number];
export type BillingPeriod = (typeof BILLING_PERIODS)[number];
export type PlanSelectionStatus = (typeof PLAN_SELECTION_STATUSES)[number];

export const PLAN_CONTACT_LIMITS = Object.freeze({ name: 120, email: 254, company: 200 });
export const PLAN_IDEMPOTENCY_KEY_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const BILLING_CONTACT_TEXT_PATTERN = /^[^\u0000-\u001f\u007f]+$/;
export const BILLING_CONTACT_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface PublicPlan {
  name: PlanName;
  monthlyPrice: number | null;
  annualMonthlyPrice: number | null;
  annualTotal: number | null;
  requiresQuote: boolean;
}

/** USD list prices. Annual totals are charged once per year, not once per month. */
export const PLAN_CATALOG: readonly Readonly<PublicPlan>[] = Object.freeze([
  Object.freeze({ name: "Starter" as const, monthlyPrice: 0, annualMonthlyPrice: 0, annualTotal: 0, requiresQuote: false }),
  Object.freeze({ name: "Neural Pro" as const, monthlyPrice: 49, annualMonthlyPrice: 39, annualTotal: 468, requiresQuote: false }),
  Object.freeze({ name: "Enterprise" as const, monthlyPrice: null, annualMonthlyPrice: null, annualTotal: null, requiresQuote: true }),
]);

export function getPlanAmountDue(plan: PlanName, billingPeriod: BillingPeriod): number | null {
  const entry = PLAN_CATALOG.find((candidate) => candidate.name === plan);
  if (!entry) throw new Error("Unsupported plan.");
  return billingPeriod === "annual" ? entry.annualTotal : entry.monthlyPrice;
}
