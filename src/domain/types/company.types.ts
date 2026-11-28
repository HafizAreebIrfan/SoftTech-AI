import { ApiParam } from "./apiparam.types";
import type { BillingPeriod, PlanName, PlanSelectionStatus } from "../plans/planCatalog";

export interface CompanyBillingContact {
  name: string;
  email: string;
  company?: string;
}

/** One bounded, latest request; this is not a payment or subscription record. */
export interface CompanyPlanSelection {
  plan: PlanName;
  billingPeriod: BillingPeriod;
  status: PlanSelectionStatus;
  requestedAt: Date;
  idempotencyKey: string;
  billingContact?: CompanyBillingContact;
}

export interface IOAuth {
  authorizationUrl?: string;
  tokenUrl?: string;
  clientId?: string;
  clientSecret?: string;
  scopes?: string[];
}

export interface ICompanyAuthStrategy {
  strategyType?: "none" | "api_key" | "bearer" | "oauth2" | "custom_header";
  apiKey?: string;
  authHeader?: string;
  bearerToken?: string;
  // For User OAuth 2.0 (ChatGPT / MCP User OAuth)
  authorizationServer?: string;
  authorizationEndpoint?: string;
  tokenEndpoint?: string;
  clientId?: string;
  clientSecret?: string;
  scopes?: string[];
  // Optional deep links the company opted into at registration. Each governs a
  // widget redirect button and is only emitted (and only rendered) when set, so
  // a company that did not register a link never shows that button. URL values
  // may carry {placeholder} tokens (e.g. {id}, {date}) interpolated per record.
  hasGlobalCheckout?: boolean;
  globalCheckoutUrl?: string; // "Buy now / Continue to checkout" target
  hasProductPages?: boolean;
  shopCatalogUrl?: string; // fullscreen "Open in {company}" → catalog page
  productItemUrlTemplate?: string; // "View on {company}" → single item page
}

export interface IApi {
  id?: string;
  name: string;
  mcpToolName?: string;
  mcpDescription?: string;
  baseUrl: string;
  endpoint: string;
  method?: string;
  authType?: string;
  requiresAuth?: boolean;
  headers?: any[];
  params?: ApiParam[];
  bodyMode?: "json" | "multipart";
  body?: ApiParam[];
  apiKey?: string;
  authHeader?: string;
  bearerToken?: string;
  oauth?: IOAuth;
  oauthTokenUrl?: string;
  oauthClientId?: string;
  oauthClientSecret?: string;
  platformType?: "web" | "mobile" | "both";
  audience?: "customer" | "admin";
  isCheckout?: boolean;
  isCheckoutApi?: boolean;
  webCheckoutUrl?: string;
  mobileDeepLink?: string;
  isRealtimeApi?: boolean;
  streamUrl?: string;
  apiSchema?: Record<string, unknown>;
  inputFieldMap?: any;
  outputFieldMap?: any;
  fallbackWidget?: any;
  mcpResourceUri?: string;
  isWidgetEnabled?: boolean;
  isMapViewEnabled?: boolean;
  uiConfig?: any;
  sampleResponse?: any;
  testedonregister?: boolean;
}

export interface IUiPreference {
  layout?: string;
  themeColor?: string;
  audienceDefault?: string;
}

export type CompanyStatus =
  | "draft"
  | "ready-for-testing"
  | "active"
  | "pending"
  | "published"
  | "not_applied";

export interface ICompany {
  _id?: string;
  id?: string;
  role?: "admin" | "company" | "user";
  companyName: string;
  mcpSlug?: string;
  email: string;
  password?: string;
  phone?: string;
  apis?: IApi[];
  authStrategy?: ICompanyAuthStrategy;
  uiPreference?: IUiPreference | null;
  googleMapsApiKey?: string;
  onBoarding?: boolean;
  onboardingStep?: number;
  /** Dashboard onboarding step: 1=MCP, 2=Plans, 3=Deploy (never 4). */
  dashboardOnboardingStep?: number;
  isSignupOnboardingDone?: boolean;
  signupOnboardingStep?: number;
  isDashboardOnboardingDone?: boolean;
  status?: CompanyStatus | string;
  plan?: string;
  currentPlan?: string | null;
  /** Absent on legacy rows: currentPlan alone does not establish an active plan. */
  planStatus?: "active" | "inactive";
  currentBillingPeriod?: BillingPeriod;
  planActivatedAt?: Date;
  planSelection?: CompanyPlanSelection;
  totalSpent?: number;
  passwordResetOTP?: string;
  passwordResetOTPExpires?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
