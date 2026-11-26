import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  getAdminAllCompanies,
  getAdminCharts,
  getAdminCompanyDetail,
  getAdminHealth,
  getAdminStats,
  updateAdminCompanyStatus,
  type AdminBillingPeriod,
  type AdminCompanyStatus,
  type AdminPlanSelectionStatus,
  type AdminPlanStatus,
} from "../adapters/api/adminApi";
import { useAuthStore } from "../infrastructure/store/authStore";

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const amount = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const count = (value: unknown): number | null => {
  const number = amount(value);
  return number !== null && number >= 0 && Number.isInteger(number) ? number : null;
};

export interface AdminApiRecord {
  id: string | null;
  name: string | null;
  endpoint: string | null;
  method: string | null;
  authType: string | null;
  status: string | null;
}

export interface AdminPlanSelectionRecord {
  plan: string | null;
  billingPeriod: AdminBillingPeriod | null;
  status: AdminPlanSelectionStatus | null;
  requestedAt: string | null;
  billingContact: { name: string | null; email: string | null; company: string | null } | null;
}

export interface AdminCompanyRecord {
  id: string | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  plan: string | null;
  currentPlan: string | null;
  planStatus: AdminPlanStatus | null;
  currentBillingPeriod: AdminBillingPeriod | null;
  planActivatedAt: string | null;
  planSelection: AdminPlanSelectionRecord | null;
  status: string | null;
  apis: AdminApiRecord[] | null;
  apisCount: number | null;
  createdAt: string | null;
  mcpSlug: string | null;
  onboardingStep: number | null;
  isDashboardOnboardingDone: boolean | null;
}

const billingPeriod = (value: unknown): AdminBillingPeriod | null =>
  value === "monthly" || value === "annual" ? value : null;

function mapAdminPlanSelection(value: unknown): AdminPlanSelectionRecord | null {
  if (value == null) return null;
  if (!record(value)) throw new Error("The server returned an invalid plan selection.");
  const contact = record(value.billingContact) ? value.billingContact : null;
  return {
    plan: text(value.plan),
    billingPeriod: billingPeriod(value.billingPeriod),
    status: value.status === "active" || value.status === "pending_payment" || value.status === "pending_quote" || value.status === "pending_change" ? value.status : null,
    requestedAt: text(value.requestedAt),
    billingContact: contact ? { name: text(contact.name), email: text(contact.email), company: text(contact.company) } : null,
  };
}

export function formatAdminPlanStatus(value: AdminPlanStatus | null): string {
  if (value === "active") return "Active (recorded)";
  if (value === "inactive") return "Inactive (recorded)";
  return "Activation not verified";
}

export function formatAdminPlanSelectionStatus(value: AdminPlanSelectionStatus | null): string {
  switch (value) {
    case "active": return "Active selection (recorded)";
    case "pending_payment": return "Pending payment";
    case "pending_quote": return "Pending quote";
    case "pending_change": return "Pending change";
    default: return "Selection status not recorded";
  }
}

export function formatAdminBillingPeriod(value: AdminBillingPeriod | null): string {
  return value === "monthly" ? "Monthly" : value === "annual" ? "Annual" : "Not recorded";
}

export function mapAdminCompany(value: unknown): AdminCompanyRecord {
  if (!record(value)) throw new Error("The server returned an invalid company record.");
  const apis = Array.isArray(value.apis) ? value.apis.map((api): AdminApiRecord => {
    if (!record(api)) throw new Error("The server returned an invalid API record.");
    return {
      id: text(api.id) ?? text(api._id),
      name: text(api.name) ?? text(api.title),
      endpoint: text(api.endpoint) ?? text(api.url),
      method: text(api.method),
      authType: text(api.authType),
      status: text(api.status),
    };
  }) : null;
  return {
    id: text(value.id) ?? text(value._id),
    name: text(value.companyName) ?? text(value.name),
    email: text(value.email),
    phone: text(value.phone),
    plan: text(value.currentPlan) ?? text(value.plan),
    currentPlan: text(value.currentPlan),
    planStatus: value.planStatus === "active" || value.planStatus === "inactive" ? value.planStatus : null,
    currentBillingPeriod: billingPeriod(value.currentBillingPeriod),
    planActivatedAt: text(value.planActivatedAt),
    planSelection: mapAdminPlanSelection(value.planSelection),
    status: text(value.status),
    apis,
    apisCount: apis === null ? count(value.apisCount) ?? count(value.apiCount) : apis.length,
    createdAt: text(value.createdAt) ?? text(value.registrationDate),
    mcpSlug: text(value.mcpSlug),
    onboardingStep: count(value.dashboardOnboardingStep) ?? count(value.onboardingStep),
    isDashboardOnboardingDone: typeof value.isDashboardOnboardingDone === "boolean" ? value.isDashboardOnboardingDone : null,
  };
}

export function parseAdminCompanies(value: unknown): AdminCompanyRecord[] {
  if (!Array.isArray(value)) throw new Error("The server did not return a company list.");
  return value.map(mapAdminCompany);
}

export function parseAdminCompanyDetail(value: unknown, companyId: string): AdminCompanyRecord | null {
  if (value === null) return null;
  const company = mapAdminCompany(value);
  if (company.id !== null && company.id !== companyId) {
    throw new Error("The returned company does not match the requested record.");
  }
  return company;
}

export function formatAdminDate(value: string | null): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not recorded" : date.toLocaleDateString(undefined, {
    month: "short", day: "numeric", year: "numeric",
  });
}

export function parseAdminStats(value: unknown) {
  if (value === null) return null;
  if (!record(value)) throw new Error("The server did not return dashboard totals.");
  return {
    totalCompanies: count(value.totalCompanies),
    publishedCompanies: count(value.publishedCompanies),
    onboardingCompanies: count(value.onboardingCompanies),
    lifetimeEarnings: amount(value.lifetimeEarnings),
    revenueThisYear: amount(value.revenueThisYear),
    paymentCurrency: text(value.paymentCurrency),
    paymentTotalsByCurrency: parseSeries(value.paymentTotalsByCurrency),
    revenueByYear: parseSeries(value.revenueByYear),
    revenueByCurrencyAndYear: parseCurrencySeries(value.revenueByCurrencyAndYear),
  };
}

function parseSeries(value: unknown): Record<string, number> | null {
  if (value === undefined || value === null) return null;
  if (!record(value) || Object.values(value).some((item) => amount(item) === null)) {
    throw new Error("The server returned invalid chart values.");
  }
  return value as Record<string, number>;
}

function parseCurrencySeries(value: unknown): Record<string, Record<string, number>> | null {
  if (value == null) return null;
  if (!record(value)) throw new Error("The server returned an invalid currency breakdown.");
  return Object.fromEntries(Object.entries(value).map(([currency, values]) => {
    const series = parseSeries(values);
    if (!series) throw new Error("The server returned an invalid currency series.");
    return [currency, series];
  }));
}

// UNKNOWN may contain several currencies. Retain it in parsed data but never
// present its aggregate as if it were a comparable amount in one currency.
export function isAdminCurrencyRecorded(value: string | null): value is string {
  return value !== null && /^[A-Z]{3}$/i.test(value);
}

export function adminPaymentTotals(value: {
  paymentTotalsByCurrency: Record<string, number> | null;
  paymentCurrency: string | null;
  lifetimeEarnings: number | null;
}) {
  if (value.paymentTotalsByCurrency !== null) {
    const entries = Object.entries(value.paymentTotalsByCurrency);
    return {
      entries: entries.filter(([currency]) => isAdminCurrencyRecorded(currency)).sort(([a], [b]) => a.localeCompare(b)),
      hasUnknownCurrency: entries.some(([currency]) => !isAdminCurrencyRecorded(currency)),
    };
  }
  if (isAdminCurrencyRecorded(value.paymentCurrency) && value.lifetimeEarnings !== null) {
    return { entries: [[value.paymentCurrency, value.lifetimeEarnings] as const], hasUnknownCurrency: false };
  }
  return null;
}

export function parseAdminCharts(value: unknown) {
  if (value === null) return null;
  if (!record(value)) throw new Error("The server did not return chart data.");
  return {
    companyGrowthByYear: parseSeries(value.companyGrowthByYear),
    revenueByYear: parseSeries(value.revenueByYear),
    paymentCurrency: text(value.paymentCurrency),
    paymentTotalsByCurrency: parseSeries(value.paymentTotalsByCurrency),
    revenueByCurrencyAndYear: parseCurrencySeries(value.revenueByCurrencyAndYear),
  };
}

export function parseAdminHealth(value: unknown) {
  if (value === null) return null;
  if (!record(value)) throw new Error("The server did not return process health data.");
  const requests = record(value.requests) ? value.requests : {};
  const memory = record(value.memory) ? value.memory : {};
  const database = record(value.database) ? value.database : {};
  return {
    requests: count(requests.total) ?? count(value.totalRequests),
    heapUsed: amount(memory.heapUsed),
    heapUsedFormatted: text(memory.heapUsedFormatted),
    uptime: amount(value.uptime),
    databaseStatus: text(database.status),
  };
}

export function adminResponseData(response: unknown): unknown {
  if (!record(response) || response.success !== true) {
    throw new Error(record(response) ? text(response.message) ?? "The admin request was not successful." : "The server returned an invalid admin response.");
  }
  if (!("data" in response) || response.data === undefined) {
    throw new Error("The admin response is missing its data.");
  }
  return response.data;
}

export const adminQueryKeys = {
  root: (accountId: string, role: string) => ["admin-data", accountId, role] as const,
  companies: (accountId: string, role: string) => [...adminQueryKeys.root(accountId, role), "companies"] as const,
  company: (accountId: string, role: string, companyId: string) => [...adminQueryKeys.root(accountId, role), "company", companyId] as const,
  stats: (accountId: string, role: string) => [...adminQueryKeys.root(accountId, role), "stats"] as const,
  charts: (accountId: string, role: string) => [...adminQueryKeys.root(accountId, role), "charts"] as const,
  health: (accountId: string, role: string) => [...adminQueryKeys.root(accountId, role), "health"] as const,
};

function requireAdminSession(accountId: string, role: string) {
  const session = useAuthStore.getState();
  if (!accountId || role !== "admin" || !session.isAuthenticated || session.user?.id !== accountId || session.user?.role !== role) {
    throw new Error("An active administrator session is required.");
  }
}

async function requestAdminData(accountId: string, role: string, request: () => Promise<unknown>) {
  // enabled alone does not protect manual refetches or in-flight account changes.
  requireAdminSession(accountId, role);
  const response = await request();
  requireAdminSession(accountId, role);
  return adminResponseData(response);
}

const queryDefaults = { staleTime: 30_000, gcTime: 0, retry: 1, refetchOnWindowFocus: false } as const;

export const adminQueries = {
  companies: (accountId: string, role: string) => ({
    ...queryDefaults,
    queryKey: adminQueryKeys.companies(accountId, role),
    queryFn: async () => parseAdminCompanies(await requestAdminData(accountId, role, getAdminAllCompanies)),
  }),
  company: (accountId: string, role: string, companyId: string) => ({
    ...queryDefaults,
    queryKey: adminQueryKeys.company(accountId, role, companyId),
    queryFn: async () => {
      if (!companyId.trim()) throw new Error("A company ID is required.");
      return parseAdminCompanyDetail(await requestAdminData(accountId, role, () => getAdminCompanyDetail(companyId)), companyId);
    },
  }),
  stats: (accountId: string, role: string) => ({
    ...queryDefaults,
    queryKey: adminQueryKeys.stats(accountId, role),
    queryFn: async () => parseAdminStats(await requestAdminData(accountId, role, getAdminStats)),
  }),
  charts: (accountId: string, role: string) => ({
    ...queryDefaults,
    queryKey: adminQueryKeys.charts(accountId, role),
    queryFn: async () => parseAdminCharts(await requestAdminData(accountId, role, getAdminCharts)),
  }),
  health: (accountId: string, role: string) => ({
    ...queryDefaults,
    queryKey: adminQueryKeys.health(accountId, role),
    queryFn: async () => parseAdminHealth(await requestAdminData(accountId, role, getAdminHealth)),
  }),
};

function useAdminAccess() {
  const accountId = useAuthStore((state) => state.user?.id ?? "");
  const role = useAuthStore((state) => state.user?.role ?? "");
  const authenticated = useAuthStore((state) => state.isAuthenticated);
  return { accountId, role, enabled: authenticated && Boolean(accountId) && role === "admin" };
}

export function useAdminData() {
  const access = useAdminAccess();
  return useQuery({ ...adminQueries.companies(access.accountId, access.role), enabled: access.enabled });
}

export function useAdminCompany(companyId: string) {
  const access = useAdminAccess();
  return useQuery({ ...adminQueries.company(access.accountId, access.role, companyId), enabled: access.enabled && Boolean(companyId) });
}

export function useAdminStats() {
  const access = useAdminAccess();
  return useQuery({ ...adminQueries.stats(access.accountId, access.role), enabled: access.enabled });
}

export function useAdminCharts() {
  const access = useAdminAccess();
  return useQuery({ ...adminQueries.charts(access.accountId, access.role), enabled: access.enabled });
}

export function useAdminHealth() {
  const access = useAdminAccess();
  return useQuery({ ...adminQueries.health(access.accountId, access.role), enabled: access.enabled });
}

type AdminStatusScope = { accountId: string; role: string; companyId: string };

export function adminStatusMutation(client: QueryClient, accountId: string, role: string, companyId: string) {
  return {
    mutationKey: [...adminQueryKeys.company(accountId, role, companyId), "status"],
    retry: false,
    onMutate: () => {
      requireAdminSession(accountId, role);
      return { accountId, role, companyId };
    },
    mutationFn: async (status: AdminCompanyStatus) => {
      requireAdminSession(accountId, role);
      const response = await updateAdminCompanyStatus(companyId, status);
      if (!record(response) || response.success !== true) {
        throw new Error(record(response) ? text(response.message) ?? "The recorded company status could not be updated." : "The server returned an invalid status response.");
      }
      return response;
    },
    onSuccess: async (response: Awaited<ReturnType<typeof updateAdminCompanyStatus>>, status: AdminCompanyStatus, scope: AdminStatusScope | undefined) => {
      // A pending mutation must invalidate its original identity, not a newly
      // signed-in account. Never manufacture a record from the submitted status.
      const identity = scope ?? { accountId, role, companyId };
      let updated: AdminCompanyRecord | null = null;
      try {
        if (record(response.data)) updated = parseAdminCompanyDetail(response.data, identity.companyId);
      } catch {
        // A successful write still needs a refresh if its response is incomplete.
      }
      const session = useAuthStore.getState();
      if (updated?.id === identity.companyId && updated.status === status && session.isAuthenticated && session.user?.id === identity.accountId && session.user?.role === identity.role) {
        client.setQueryData(adminQueryKeys.company(identity.accountId, identity.role, identity.companyId), updated);
      }
      await Promise.all([
        client.invalidateQueries({ queryKey: adminQueryKeys.companies(identity.accountId, identity.role) }),
        client.invalidateQueries({ queryKey: adminQueryKeys.company(identity.accountId, identity.role, identity.companyId) }),
        client.invalidateQueries({ queryKey: adminQueryKeys.stats(identity.accountId, identity.role) }),
        client.invalidateQueries({ queryKey: adminQueryKeys.charts(identity.accountId, identity.role) }),
      ]);
    },
  };
}

export function useUpdateAdminCompanyStatus(companyId: string) {
  const access = useAdminAccess();
  const client = useQueryClient();
  return useMutation(adminStatusMutation(client, access.accountId, access.role, companyId));
}
