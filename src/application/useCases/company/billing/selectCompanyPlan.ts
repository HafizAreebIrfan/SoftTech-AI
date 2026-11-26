import { z } from "zod";
import type { ICompanyRepository, CompanyPlanSelectionUpdate } from "../../../ports/companies/register/companyregisterrepository";
import type { ICompany, CompanyPlanSelection } from "../../../../domain/types/company.types";
import {
  BILLING_PERIODS, PLAN_NAMES, PLAN_CONTACT_LIMITS, PLAN_IDEMPOTENCY_KEY_PATTERN,
  BILLING_CONTACT_TEXT_PATTERN, BILLING_CONTACT_EMAIL_PATTERN, getPlanAmountDue,
} from "../../../../domain/plans/planCatalog";
import type { BillingPeriod, PlanName, PlanSelectionStatus } from "../../../../domain/plans/planCatalog";

export class CompanyPlanSelectionError extends Error {
  constructor(public readonly status: 422 | 403 | 409 | 404, message: string) {
    super(message);
    this.name = "CompanyPlanSelectionError";
  }
}

const companyIdSchema = z.string().regex(/^[0-9a-f]{24}$/i);
// Zod omits __proto__ while parsing objects; check raw own keys as well so
// every unknown field is rejected rather than silently discarded.
const hasOnlyKeys = (value: unknown, allowed: readonly string[]): value is Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return (prototype === Object.prototype || prototype === null) &&
    Reflect.ownKeys(value).every((key) => typeof key === "string" && allowed.includes(key));
};
const contactText = (max: number) => z.string().max(max).regex(BILLING_CONTACT_TEXT_PATTERN).trim().min(1);
const selectionSchema = z.object({
  plan: z.enum(PLAN_NAMES),
  billingPeriod: z.enum(BILLING_PERIODS),
  idempotencyKey: z.string().length(36).regex(PLAN_IDEMPOTENCY_KEY_PATTERN).toLowerCase(),
  billingContact: z.object({
    name: contactText(PLAN_CONTACT_LIMITS.name),
    email: z.string().max(PLAN_CONTACT_LIMITS.email).regex(BILLING_CONTACT_TEXT_PATTERN).trim().toLowerCase().regex(BILLING_CONTACT_EMAIL_PATTERN),
    company: contactText(PLAN_CONTACT_LIMITS.company).optional(),
  }).strict().optional(),
}).strict();

type SelectionIntent = z.infer<typeof selectionSchema>;
type SelectionRepository = Pick<ICompanyRepository, "findById" | "updatePlanSelectionIfCurrent">;

export interface CompanyPlanSelectionResult {
  outcome: "activated" | "pending_payment" | "pending_quote" | "pending_change" | "unchanged";
  paymentProcessed: false;
  amountDue: number | null;
  currency: "USD";
  billingPeriod: BillingPeriod;
  plan: PlanName;
}

export function validatePlanCompanyId(value: unknown): string {
  const parsed = companyIdSchema.safeParse(value);
  if (!parsed.success) throw new CompanyPlanSelectionError(422, "A valid company ID is required.");
  return parsed.data.toLowerCase();
}

const sameIntent = (saved: CompanyPlanSelection, intent: SelectionIntent): boolean =>
  saved.plan === intent.plan && saved.billingPeriod === intent.billingPeriod &&
  Boolean(saved.billingContact) === Boolean(intent.billingContact) &&
  saved.billingContact?.name === intent.billingContact?.name &&
  saved.billingContact?.email === intent.billingContact?.email &&
  saved.billingContact?.company === intent.billingContact?.company;

const receipt = (selection: CompanyPlanSelection): CompanyPlanSelectionResult => ({
  outcome: selection.status === "active" ? "activated" : selection.status,
  paymentProcessed: false,
  amountDue: getPlanAmountDue(selection.plan, selection.billingPeriod),
  currency: "USD",
  billingPeriod: selection.billingPeriod,
  plan: selection.plan,
});

function buildUpdates(company: ICompany, intent: SelectionIntent, requestedAt: Date): CompanyPlanSelectionUpdate {
  // Unknown legacy non-Starter plans are preserved too: unknown is not inactive.
  // A downgrade requires a future explicit change flow, never implicit cancellation.
  const preserveCurrentPlan = Boolean(company.currentPlan) &&
    company.currentPlan !== "Starter" && company.planStatus !== "inactive";
  const status: PlanSelectionStatus = intent.plan === "Enterprise"
    ? "pending_quote"
    : intent.plan === "Neural Pro"
      ? "pending_payment"
      : preserveCurrentPlan ? "pending_change" : "active";
  const planSelection: CompanyPlanSelection = {
    plan: intent.plan,
    billingPeriod: intent.billingPeriod,
    idempotencyKey: intent.idempotencyKey,
    requestedAt,
    status,
    ...(intent.billingContact ? { billingContact: intent.billingContact } : {}),
  };
  if (status !== "active") return { planSelection };
  return {
    planSelection,
    currentPlan: "Starter",
    planStatus: "active",
    currentBillingPeriod: intent.billingPeriod,
    planActivatedAt: company.currentPlan === "Starter" && company.planStatus === "active" && company.planActivatedAt
      ? company.planActivatedAt : requestedAt,
  };
}

/** Persists only the latest request, with idempotence while that key is retained.
 * There is deliberately no charge, payment row, paidAt, or spending mutation.
 */
export async function selectCompanyPlan(
  repository: SelectionRepository,
  companyId: string,
  input: unknown,
  now: () => Date = () => new Date(),
): Promise<{ company: ICompany; result: CompanyPlanSelectionResult }> {
  const id = validatePlanCompanyId(companyId);
  if (!hasOnlyKeys(input, ["plan", "billingPeriod", "idempotencyKey", "billingContact"]) ||
      (Object.prototype.hasOwnProperty.call(input, "billingContact") &&
        !hasOnlyKeys(input.billingContact, ["name", "email", "company"]))) {
    throw new CompanyPlanSelectionError(422, "Invalid plan selection request.");
  }
  const parsed = selectionSchema.safeParse(input);
  if (!parsed.success) throw new CompanyPlanSelectionError(422, "Invalid plan selection request.");
  const intent = parsed.data;
  let requestedAt: Date | undefined;

  // Four atomic attempts, followed by a final read to recognize a racing replay.
  // Never fall back to an unguarded update when a repository lacks CAS support.
  for (let attempt = 0; attempt <= 4; attempt++) {
    const company = await repository.findById(id);
    if (!company) throw new CompanyPlanSelectionError(404, "Company not found.");
    const saved = company.planSelection;
    if (saved?.idempotencyKey.toLowerCase() === intent.idempotencyKey) {
      if (!sameIntent(saved, intent)) {
        throw new CompanyPlanSelectionError(409, "This idempotency key was already used for a different plan request.");
      }
      return { company, result: receipt(saved) };
    }
    if (attempt === 4) break;
    if (!repository.updatePlanSelectionIfCurrent) throw new Error("Atomic plan updates are unavailable.");
    if (!requestedAt) {
      requestedAt = new Date(now().getTime());
      if (!Number.isFinite(requestedAt.getTime())) throw new Error("Invalid plan request clock.");
    }
    const expectedUpdatedAt = company.updatedAt == null ? undefined : new Date(company.updatedAt);
    if (expectedUpdatedAt && !Number.isFinite(expectedUpdatedAt.getTime())) throw new Error("Invalid company version.");
    const updates = buildUpdates(company, intent, requestedAt);
    const updated = await repository.updatePlanSelectionIfCurrent(id, expectedUpdatedAt, updates);
    if (updated) return { company: updated, result: receipt(updates.planSelection) };
  }
  throw new CompanyPlanSelectionError(409, "Company changed during this request. Retry with the same idempotency key.");
}
