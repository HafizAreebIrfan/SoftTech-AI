import { PlatformType, WidgetAudience } from "./GenericWidget";
import type { ApiBodyMode } from "../../types/apiBody.types";

export interface CompanyInformation {
  id: string;
  name: string;
  email: string;
  password: string;
  subdomain: string;
}

export interface CompanyApiInformation {
  apis: ApisInformation[];
}

export interface ApisInformation {
  id?: string;
  _id?: string;
  mcpToolName?: string;
  bodyMode?: ApiBodyMode;
  name: string;
  method: string;
  baseUrl: string;
  endpoint: string;
  authType: string;
  authtype?: string;
  headers: any[];
  params: any[];
  body?: any[];
  samplequery?: any;
  sampleResponse?: any;
  platformType?: PlatformType;
  audience?: WidgetAudience;
  webCheckoutUrl?: string;
  mobileDeepLink?: string;
  isRealtimeApi?: boolean;
  streamUrl?: string;
  apiSchema?: any;
  schema?: any;
  authHeader?: string;
  apiKey?: string;
  bearerToken?: string;
  oauth?: {
    tokenUrl?: string;
    clientId?: string;
    clientSecret?: string;
  };
  mcpDescription?: string;
}

export interface CompanyUIInformation {
  layout?: string;
  themeColor?: string;
  audienceDefault?: string;
}

export interface SignupResonse {
  _id: string;
  mcpSlug?: string;
  companyName: string;
  email: string;
  password: string;
  phone: string;
  apis: ApisInformation[] | null;
  uiPreference: {} | string | null;
  onboardingStep: number;
  isSignupOnboardingDone?: boolean;
  signupOnboardingStep?: number;
  status: string;
  token?: string;
  createdAt: string;
  updatedAt: string;
}
