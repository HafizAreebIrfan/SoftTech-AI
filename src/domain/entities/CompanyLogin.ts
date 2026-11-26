export interface User {
  id: string;
  name: string;
  email: string;
  role?: string;
  isSignupOnboardingDone?: boolean;
  signupOnboardingStep?: number;
  onboardingStep?: number;
  dashboardOnboardingStep?: number;
  isDashboardOnboardingDone?: boolean;
  status?: string;
  mcpSlug?: string;
  currentPlan?: string | null;
  planStatus?: "active" | "inactive" | null;
  currentBillingPeriod?: "monthly" | "annual" | null;
  planActivatedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  uiPreference?: { layout?: string; themeColor?: string; audienceDefault?: string; [key: string]: unknown };
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface LoginResponse {
  user?: User;
  message?: string;
}
