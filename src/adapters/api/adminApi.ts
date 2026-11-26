import { env } from "../../infrastructure/config/env";
import { get, post } from "./httpClient";

const baseUrl = env.isDev ? env.apiBaseUrlLocal : env.apiBaseUrl;

export interface AdminPaymentMetadata {
  paymentCurrency?: string | null;
  paymentTotalsByCurrency?: Record<string, number> | null;
  revenueByCurrencyAndYear?: Record<string, Record<number, number>> | null;
}

export interface AdminDashboardStats extends AdminPaymentMetadata {
  totalCompanies: number;
  publishedCompanies: number;
  onboardingCompanies: number;
  lifetimeEarnings: number | null;
  revenueThisYear: number | null;
  revenueByYear?: Record<number, number> | null;
  statusBreakdown?: Record<string, number>;
}

export type AdminPlanStatus = "active" | "inactive";
export type AdminBillingPeriod = "monthly" | "annual";
export type AdminPlanSelectionStatus = "active" | "pending_payment" | "pending_quote" | "pending_change";

export interface AdminPlanSelection {
  plan: string;
  billingPeriod: AdminBillingPeriod;
  status: AdminPlanSelectionStatus;
  requestedAt: string;
  billingContact?: { name: string; email: string; company?: string } | null;
}

export interface AdminCompanyItem {
  id?: string;
  _id?: string;
  name?: string | null;
  companyName?: string | null;
  email: string | null;
  plan?: string | null;
  currentPlan?: string | null;
  planStatus?: AdminPlanStatus | null;
  currentBillingPeriod?: AdminBillingPeriod | null;
  planActivatedAt?: string | null;
  planSelection?: AdminPlanSelection | null;
  status: string | null;
  apisCount?: number | null;
  apis?: unknown[] | null;
  onboardingStep?: number | null;
  dashboardOnboardingStep?: number | null;
  isDashboardOnboardingDone?: boolean | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  role?: string | null;
  owner?: string | null;
  apiCount?: number | null;
  phone?: string | null;
  mcpSlug?: string | null;
}

export interface AdminLogItem {
  _id?: string;
  method: string;
  path: string;
  ip: string;
  timestamp: string;
  userAgent?: string;
  responseTime?: number;
  statusCode?: number;
}

export interface SystemHealthData {
  uptime: number;
  uptimeFormatted?: string;
  memory: {
    rss: number | string;
    heapTotal: number | string;
    heapUsed: number | string;
    external: number | string;
    rssFormatted?: string;
    heapTotalFormatted?: string;
    heapUsedFormatted?: string;
  };
  database: {
    status: string;
    readyState: number;
    connected?: boolean;
  };
  totalRequests: number;
  requests?: {
    total: number;
  };
}

export const getAdminStats = async (): Promise<{
  success: boolean;
  data: AdminDashboardStats;
}> => {
  return get(`${baseUrl}/api/admin/dashboard/stats`, { skipRedirect: true });
};

export const getAdminSummary = async (): Promise<{
  success: boolean;
  data: AdminDashboardStats;
}> => {
  return get(`${baseUrl}/api/admin/dashboard/summary`, { skipRedirect: true });
};

export const getAdminTopCompanies = async (
  limit = 5,
): Promise<{
  success: boolean;
  data: AdminCompanyItem[];
}> => {
  return get(`${baseUrl}/api/admin/dashboard/top-companies?limit=${limit}`, {
    skipRedirect: true,
  });
};

export const getAdminAllCompanies = async (): Promise<{
  success: boolean;
  data: AdminCompanyItem[];
}> => {
  return get(`${baseUrl}/api/admin/dashboard/all-companies`, {
    skipRedirect: true,
  });
};

export const getAdminCompanyDetail = async (
  companyId: string,
): Promise<{
  success: boolean;
  data: AdminCompanyItem | null;
}> => {
  return get(`${baseUrl}/api/admin/dashboard/${encodeURIComponent(companyId)}`, {
    skipRedirect: true,
  });
};

export const getAdminCharts = async (): Promise<{
  success: boolean;
  data: AdminPaymentMetadata & {
    revenueByYear: Record<number, number> | null;
    companyGrowthByYear: Record<number, number> | null;
  };
}> => {
  return get(`${baseUrl}/api/admin/dashboard/charts`, { skipRedirect: true });
};

export const getAdminLogs = async (): Promise<{
  success: boolean;
  data: AdminLogItem[];
}> => {
  return get(`${baseUrl}/api/admin/logs`, { skipRedirect: true });
};

export const getAdminHealth = async (): Promise<{
  success: boolean;
  data: SystemHealthData;
}> => {
  return get(`${baseUrl}/api/admin/health`, { skipRedirect: true });
};

export const getAdminMe = async (): Promise<{
  success: boolean;
  user: any;
}> => {
  return get(`${baseUrl}/api/admin/me`, { skipRedirect: true });
};

export const ADMIN_COMPANY_STATUSES = [
  "draft", "ready-for-testing", "pending", "active", "published", "not_applied",
] as const;

export type AdminCompanyStatus = typeof ADMIN_COMPANY_STATUSES[number];

export const updateAdminCompanyStatus = async (
  companyId: string,
  status: AdminCompanyStatus,
): Promise<{ success: boolean; message?: string; data?: unknown }> => {
  if (!companyId.trim()) throw new Error("A company ID is required.");
  if (!ADMIN_COMPANY_STATUSES.includes(status)) throw new Error("Choose a supported company status.");
  return post(`${baseUrl}/api/admin/companies/${encodeURIComponent(companyId)}/status`, { status }, {
    skipRedirect: true,
  });
};

export const updateAdminCompanyRole = async (
  companyId: string,
  role: "admin" | "company" | "user",
): Promise<{
  success: boolean;
  message?: string;
  company?: any;
}> => {
  try {
    const res = await fetch(`${baseUrl}/api/admin/companies/${companyId}/role`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
      credentials: "include",
    });
    return res.json();
  } catch (err: any) {
    throw err;
  }
};
