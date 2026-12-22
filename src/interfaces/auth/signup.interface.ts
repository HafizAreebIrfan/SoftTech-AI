import type { ToolUiConfig } from "./auth.interface";
import type { ApiBodyMode } from "../../types/apiBody.types";
import type { SignupResonse } from "../../domain/entities/CompanyRegister";
import type { SignupApiFailure } from "./signupRecovery.interface";
import {
  PlatformType,
  WidgetAudience,
} from "../../domain/entities/GenericWidget";

export interface CompanyAuthStrategy {
  strategyType: "none" | "api_key" | "bearer" | "oauth2" | "custom_header";
  apiKey?: string;
  authHeader?: string;
  bearerToken?: string;
  authorizationServer?: string;
  authorizationEndpoint?: string;
  tokenEndpoint?: string;
  clientId?: string;
  clientSecret?: string;
  scopes?: string[];
  globalStreamUrl?: string;
  hasGlobalCheckout?: boolean;
  globalCheckoutUrl?: string;
  hasProductPages?: boolean;
  shopCatalogUrl?: string;
  productItemUrlTemplate?: string;
}

export interface ApiConnection {
  id: string;
  mcpToolName?: string;
  apiName: string;
  apiMethod: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  apiEndpoint: string;
  apiAuthType: string;
  apiCredentials?: string;
  apiQueryParams?: string;
  apiRequestBody?: string;
  bodyMode?: ApiBodyMode;
  platformType?: PlatformType;
  audience?: WidgetAudience;
  webCheckoutUrl?: string;
  mobileDeepLink?: string;
  isCheckoutApi?: boolean;
  isRealtimeApi?: boolean;
  streamUrl?: string;
  isUserOAuth?: boolean;
  requiresAuth?: boolean;
  isTested?: boolean;
  isAnalyzed?: boolean;
  apiCheckoutTemplate?: string;
  sampleResponse?: string;
  apiSchema?: any;
  schema?: any;
  apiAuthHeader?: string;
  oauthTokenUrl?: string;
  oauthAuthorizationUrl?: string;
  oauthClientId?: string;
  apiHeaders?: string;
  mcpDescription?: string;
  isWidgetEnabled?: boolean;
  isMapViewEnabled?: boolean;
  uiConfig?: ToolUiConfig;
  hasApiKey?: boolean;
  hasBearerToken?: boolean;
  hasOAuthSecret?: boolean;
  hasBasicCredentials?: boolean;
  basicUsername?: string;
  basicPassword?: string;
  bearerToken?: string;
  apiKeyVal?: string;
}

export interface StepOneData {
  companyName: string;
  adminEmail: string;
  password?: string;
  subdomain: string;
  targetPlatform: "web" | "mobile" | "both";
}

export interface SignupStore {
  companyId: string | null;
  stepOneData: StepOneData;
  lastSavedStepOneData?: StepOneData | null;
  authStrategy?: CompanyAuthStrategy;
  apisList: ApiConnection[];
  selectedLayout:
    | "auto"
    | "dashboard"
    | "catalog"
    | "table"
    | "timeline"
    | "grid"
    | "list"
    | "cards";
  selectedThemeColor?: string;
  selectedAudienceDefault?: "customer" | "admin";
  setSelectedThemeColor: (color: string) => void;
  setSelectedAudienceDefault: (audience: "customer" | "admin") => void;
  triggerStepThreeAutoSave: () => void;
  apiTestStates: Record<
    string,
    {
      status: "idle" | "loading" | "success" | "error";
      logs: string;
      sampleResponse?: string;
      failCount?: number;
      apiSchema?: any;
    }
  >;
  saveStatus: "idle" | "saving" | "saved" | "error";
  apiSaveFailure: SignupApiFailure | null;
  saveApiConfiguration: (options?: { forProvisioning?: boolean }) => Promise<SignupResonse>;
  isStepTwoPending: boolean;
  isSignupOnboardingDone: boolean;
  signupOnboardingStep: number;
  setSignupOnboardingDone: (done: boolean) => void;
  setSignupOnboardingStep: (step: number) => void;
  setCompanyId: (id: string | null) => void;
  setStepOneData: (data: Partial<StepOneData>) => void;
  setLastSavedStepOneData: (data: StepOneData | null) => void;
  setAuthStrategy?: (strategy: Partial<CompanyAuthStrategy>) => void;
  setApisList: (
    apis: ApiConnection[] | ((prev: ApiConnection[]) => ApiConnection[]),
  ) => void;
  updateApiField: (id: string, field: keyof ApiConnection, value: any) => void;
  handleAddApi: () => void;
  handleDeleteApi: (id: string, index?: number) => void;
  handleDeleteAllApis?: () => Promise<void> | void;
  importApisBatch: (
    apis: ApiConnection[],
    mode: "append" | "replace",
  ) => Promise<void> | void;
  setSelectedLayout: (
    layout:
      | "dashboard"
      | "catalog"
      | "table"
      | "timeline"
      | "grid"
      | "list"
      | "cards",
  ) => void;
  clearStepOneData: () => void;
  clearSignupProgress: () => void;
  clearApiTestLogs: (apiId: string) => void;
  clearAllApiTestLogs: () => void;
  autoGenerateAllMockSamples: () => void;
  syncFromUser?: (user: any) => void;
  handleTestApi: (api: ApiConnection) => Promise<void>;
  prepareMultipartTest: (apiId: string) => Promise<{ companyId: string; apiId: string; expectedUpdatedAt: string }>;
  handleSaveSampleResponse: (apiId: string, sampleJson: string) => void;
  triggerAutoSave: () => void;
  saveOnboardingProgress: () => Promise<boolean>;
  handleStepTwoSubmit: (
    navigate: (opts: { to: string }) => void,
  ) => Promise<void>;
  handleEndpointUrlChange: (apiId: string, inputUrl: string) => void;
  applyTemplateSuggestions: (
    apiId: string,
    field: "apiQueryParams" | "apiHeaders" | "apiRequestBody",
    apiName: string,
    method: string,
  ) => void;
}

export interface ParamRow {
  id: string;
  key: string;
  value: string;
  isDynamic: boolean;
}

export interface PostmanTableEditorProps {
  api: ApiConnection;
  field: "apiQueryParams" | "apiHeaders" | "apiRequestBody";
  title: string;
  description: string;
  showDynamicToggle?: boolean;
  colors: Record<string, string>;
  updateApiField: (
    id: string,
    field: keyof ApiConnection,
    value: string,
  ) => void;
  stepOneData?: StepOneData;
}
