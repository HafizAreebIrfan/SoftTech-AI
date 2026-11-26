export const PLAN_CATALOG = [
  {
    name: "Starter",
    monthly: 0,
    annual: 0,
    features: [
      "5,000 API requests",
      "One MCP gateway",
      "Community support",
    ],
  },
  {
    name: "Neural Pro",
    monthly: 49,
    annual: 39,
    recommended: true,
    features: [
      "100,000 API requests",
      "Unlimited registered tools",
      "Telemetry logs",
      "Priority support",
    ],
  },
  {
    name: "Enterprise",
    monthly: null,
    annual: null,
    features: [
      "Unlimited API requests",
      "Dedicated environment",
      "Uptime agreement",
      "Custom identity setup",
    ],
  },
] as const;

export type PlanName = (typeof PLAN_CATALOG)[number]["name"];
export type BillingPeriod = "monthly" | "annual";
export type CatalogPlan = (typeof PLAN_CATALOG)[number];

export function getCatalogPlan(name?: string | null): CatalogPlan | undefined {
  const normalizedName = name?.trim().toLowerCase();
  return PLAN_CATALOG.find((plan) => plan.name.toLowerCase() === normalizedName);
}
