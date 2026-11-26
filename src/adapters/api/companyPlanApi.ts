import { get, post } from "./httpClient";
import { env } from "../../infrastructure/config/env";
import { PLAN_CATALOG, type BillingPeriod, type PlanName } from "../../domain/plans/planCatalog";

export interface PlanPrice {
  name: PlanName;
  monthlyPrice: number | null;
  annualMonthlyPrice: number | null;
  annualTotal: number | null;
  requiresQuote: boolean;
}
export interface ServerPlanCatalog {
  currency: "USD";
  paymentProviderConfigured: false;
  contactLimits: { name: number; email: number; company: number };
  plans: PlanPrice[];
}
export interface BillingContact {
  name: string;
  email: string;
  company?: string;
}
export interface PlanSelectionResult {
  outcome: "activated" | "pending_payment" | "pending_quote" | "pending_change" | "unchanged";
  paymentProcessed: false;
  amountDue: number | null;
  currency: "USD";
  billingPeriod: BillingPeriod;
  plan: PlanName;
}
export interface PlanSelectionInput {
  plan: PlanName;
  billingPeriod: BillingPeriod;
  idempotencyKey: string;
  billingContact?: BillingContact;
}
const base = env.isDev ? env.apiBaseUrlLocal : env.apiBaseUrl;
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const amount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;
const isPlanName = (value: unknown): value is PlanName => PLAN_CATALOG.some((plan) => plan.name === value);

export function parsePlanCatalog(value: unknown): ServerPlanCatalog {
  if (!record(value) || value.currency !== "USD" || value.paymentProviderConfigured !== false ||
      !Array.isArray(value.plans) || !record(value.contactLimits)) {
    throw new Error("The checkout configuration is unavailable or unsupported.");
  }
  const limits = value.contactLimits;
  if ([limits.name, limits.email, limits.company].some((limit) => !Number.isInteger(limit) || Number(limit) < 1 || Number(limit) > 1000)) {
    throw new Error("The billing contact configuration is invalid.");
  }
  const plans = value.plans.map((plan): PlanPrice => {
    if (!record(plan) || !isPlanName(plan.name) || typeof plan.requiresQuote !== "boolean") {
      throw new Error("The server returned an invalid plan.");
    }
    const quote = plan.name === "Enterprise";
    const prices = [plan.monthlyPrice, plan.annualMonthlyPrice, plan.annualTotal];
    if (plan.requiresQuote !== quote || (quote ? prices.some((price) => price !== null) : prices.some((price) => !amount(price))) ||
        (plan.name === "Starter" && prices.some((price) => price !== 0))) {
      throw new Error("The server returned invalid plan prices.");
    }
    return {
      name: plan.name,
      requiresQuote: quote,
      monthlyPrice: plan.monthlyPrice as number | null,
      annualMonthlyPrice: plan.annualMonthlyPrice as number | null,
      annualTotal: plan.annualTotal as number | null,
    };
  });
  if (plans.length !== PLAN_CATALOG.length || new Set(plans.map((plan) => plan.name)).size !== PLAN_CATALOG.length) {
    throw new Error("The plan catalog is incomplete.");
  }
  return {
    currency: "USD", paymentProviderConfigured: false, plans,
    contactLimits: { name: Number(limits.name), email: Number(limits.email), company: Number(limits.company) },
  };
}

export function normalizeBillingContact(contact: BillingContact): BillingContact {
  const name = contact.name.trim();
  const email = contact.email.trim().toLowerCase();
  const company = contact.company?.trim();
  if (!name || !email) throw new Error("Enter your billing contact name and email.");
  return { name, email, ...(company ? { company } : {}) };
}

export async function getCompanyPlanCatalog(): Promise<ServerPlanCatalog> {
  const response = await get(`${base}/api/companies/plan-catalog`, { silent: true, skipRedirect: true });
  if (response?.success !== true) throw new Error("The plan catalog is unavailable.");
  return parsePlanCatalog(response.data);
}

export async function selectCompanyPlan(companyId: string, payload: PlanSelectionInput): Promise<{ success: true; data: unknown; result: PlanSelectionResult }> {
  if (!/^[0-9a-f]{24}$/i.test(companyId)) throw new Error("A valid company account is required.");
  const response = await post(`${base}/api/companies/${encodeURIComponent(companyId)}/plan-selection`, payload, { silent: true, skipRedirect: true });
  if (response?.success !== true) throw new Error(response?.message || "The plan selection could not be saved.");
  const result = response.result;
  if (!record(response.data) || !record(result) || result.paymentProcessed !== false || result.currency !== "USD" ||
      result.plan !== payload.plan || result.billingPeriod !== payload.billingPeriod ||
      typeof result.outcome !== "string" || !["activated", "pending_payment", "pending_quote", "pending_change", "unchanged"].includes(result.outcome) ||
      (result.amountDue !== null && !amount(result.amountDue)) ||
      (result.outcome === "activated" && result.plan !== "Starter")) {
    throw new Error("The server did not return a valid plan confirmation. Refresh your plan details before retrying.");
  }
  return response;
}
