import type { ToolUiType } from "../../interfaces/auth/auth.interface";
import type { ApiBodyMode } from "../../types/apiBody.types";
import { resolveApiUiPreferences } from "../../utils/mcp/apiUiPreferences";

export interface SavedApi {
  id?: string;
  _id?: string;
  name?: string;
  method?: string;
  baseUrl?: string;
  endpoint?: string;
  authType?: string;
  requiresAuth?: boolean;
  mcpToolName?: string;
  mcpDescription?: string;
  isWidgetEnabled?: boolean;
  isMapViewEnabled?: boolean;
  uiConfig?: { uiEnabled?: boolean; mapEnabled?: boolean; uiType?: ToolUiType; [key: string]: unknown };
  params?: unknown[];
  headers?: unknown[];
  body?: unknown[];
  bodyMode?: ApiBodyMode;
  oauth?: { authorizationUrl?: string; tokenUrl?: string; clientId?: string; scopes?: string[]; flow?: string; hasOAuthSecret?: boolean };
  hasApiKey?: boolean;
  hasBearerToken?: boolean;
  hasOAuthSecret?: boolean;
  hasBasicCredentials?: boolean;
  authHeader?: string;
  apiSchema?: Record<string, any>;
  sampleResponse?: unknown;
  testedonregister?: boolean;
  [key: string]: unknown;
}

export interface SavedPlanSelection {
  plan: string;
  billingPeriod: "monthly" | "annual";
  status: "active" | "pending_payment" | "pending_quote" | "pending_change";
  requestedAt: string | null;
}

const dateString = (value: unknown): string | null =>
  typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null;

export function parseSavedPlanSelection(value: unknown): SavedPlanSelection | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const selection = value as Record<string, unknown>;
  if (typeof selection.plan !== "string" || !selection.plan.trim() ||
      typeof selection.billingPeriod !== "string" || !["monthly", "annual"].includes(selection.billingPeriod) ||
      typeof selection.status !== "string" || !["active", "pending_payment", "pending_quote", "pending_change"].includes(selection.status)) return null;
  return {
    plan: selection.plan.trim(),
    billingPeriod: selection.billingPeriod as SavedPlanSelection["billingPeriod"],
    status: selection.status as SavedPlanSelection["status"],
    requestedAt: dateString(selection.requestedAt),
  };
}

export interface CompanySnapshot {
  _id: string;
  companyName: string;
  email: string;
  mcpSlug: string | null;
  apis: SavedApi[];
  currentPlan: string | null;
  planStatus?: "active" | "inactive" | null;
  currentBillingPeriod?: "monthly" | "annual" | null;
  planActivatedAt?: string | null;
  planSelection?: SavedPlanSelection | null;
  status: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  uiPreference?: { layout?: string; themeColor?: string; audienceDefault?: string; [key: string]: unknown };
  [key: string]: unknown;
}

export function parseCompanySnapshot(value: unknown, companyId: string): CompanySnapshot {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("The server returned an invalid company record.");
  }
  const company = value as Record<string, unknown>;
  if (String(company._id || company.id || "") !== companyId || !Array.isArray(company.apis) || company.apis.some((api) => !api || typeof api !== "object" || Array.isArray(api))) {
    throw new Error("The company response does not match this workspace.");
  }
  return {
    ...company,
    _id: companyId,
    companyName: typeof company.companyName === "string" ? company.companyName : "",
    email: typeof company.email === "string" ? company.email : "",
    mcpSlug: typeof company.mcpSlug === "string" && company.mcpSlug ? company.mcpSlug : null,
    apis: company.apis as SavedApi[],
    currentPlan: typeof company.currentPlan === "string" && company.currentPlan.trim() ? company.currentPlan.trim() : null,
    planStatus: company.planStatus === "active" || company.planStatus === "inactive" ? company.planStatus : null,
    currentBillingPeriod: company.currentBillingPeriod === "monthly" || company.currentBillingPeriod === "annual" ? company.currentBillingPeriod : null,
    planActivatedAt: dateString(company.planActivatedAt),
    planSelection: parseSavedPlanSelection(company.planSelection),
    status: typeof company.status === "string" && company.status ? company.status : null,
    createdAt: typeof company.createdAt === "string" ? company.createdAt : null,
    updatedAt: typeof company.updatedAt === "string" ? company.updatedAt : null,
    uiPreference: company.uiPreference && typeof company.uiPreference === "object"
      ? company.uiPreference as CompanySnapshot["uiPreference"] : undefined,
  };
}

export function authenticationLabel(value: unknown): string {
  const type = String(value || "").toLowerCase().replace(/[\s_-]/g, "");
  if (!type) return "Not recorded";
  if (["none", "noauth"].includes(type)) return "No authentication";
  if (["apikey", "customheader"].includes(type)) return "API key";
  if (["bearer", "bearertoken"].includes(type)) return "Bearer token";
  if (["oauthuser", "useroauth"].includes(type)) return "User OAuth";
  if (["oauth", "oauth2", "oauth2.0"].includes(type)) return "OAuth 2.0";
  if (["basic", "basicauth"].includes(type)) return "Basic authentication";
  return "Other configuration";
}

export function summarizeCompany(apis: SavedApi[]) {
  const methods: Record<string, number> = {};
  const authentication: Record<string, number> = {};
  let widgets = 0;
  let maps = 0;
  let authConfigured = 0;
  for (const api of apis) {
    const preferences = resolveApiUiPreferences(api);
    if (api.bodyMode !== "multipart") {
      if (preferences.isWidgetEnabled) widgets++;
      if (preferences.isWidgetEnabled && preferences.isMapViewEnabled) maps++;
    }
    const method = String(api.method || "Unknown").toUpperCase();
    methods[method] = (methods[method] || 0) + 1;
    const auth = authenticationLabel(api.authType);
    authentication[auth] = (authentication[auth] || 0) + 1;
    if (!["No authentication", "Not recorded", "Other configuration"].includes(auth)) authConfigured++;
  }
  return {
    total: apis.length, widgets, maps, authConfigured, methods, authentication,
    widgetCoverage: apis.length ? Math.round(widgets / apis.length * 100) : null,
  };
}

export function companyMcpUrl(baseUrl: string, slug: string | null | undefined): string | null {
  return slug && /^[a-z0-9-]+$/.test(slug)
    ? `${baseUrl.replace(/\/+$/, "")}/mcp/${encodeURIComponent(slug)}` : null;
}
