import { User } from "../../domain/entities/CompanyLogin";
import type { ApiBodyMode } from "../../types/apiBody.types";

export type ToolUiType =
  | "auto"
  | "custom"
  | "catalog"
  | "mapcatalog"
  | "table"
  | "dashboard"
  | "profile"
  | "hidden";

export interface ToolUiConfig {
  uiEnabled: boolean;
  uiType: ToolUiType;
  mapEnabled: boolean;
}

export interface ApiConnection {
  id: string;
  apiName: string;
  apiMethod: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  apiEndpoint: string;
  apiAuthType: string;
  apiCredentials?: string;
  basicUsername?: string;
  basicPassword?: string;
  bearerToken?: string;
  apiKeyVal?: string;
  apiKey?: string;
  oauthClientSecret?: string;
  hasApiKey?: boolean;
  hasBearerToken?: boolean;
  hasOAuthSecret?: boolean;
  hasBasicCredentials?: boolean;
  apiQueryParams?: string;
  apiCheckoutTemplate?: string;
  apiAuthHeader?: string;
  oauthTokenUrl?: string;
  oauthClientId?: string;
  oauthAuthorizationUrl?: string;
  requiresAuth?: boolean;
  apiHeaders?: string;
  headers?: any[];
  uiConfig?: ToolUiConfig;
  isWidgetEnabled?: boolean;
  isMapViewEnabled?: boolean;
  mcpDescription?: string;
  mcpToolName?: string;
  apiSchema?: any;
  sampleResponse?: any;
  isAnalyzed?: boolean;
  isTested?: boolean;
  params?: any[];
  body?: any[];
  bodyMode?: ApiBodyMode;
  rawIndex?: number;
}

export const DEFAULT_TOOL_UI_CONFIG: ToolUiConfig = {
  uiEnabled: false,
  uiType: "auto",
  mapEnabled: false,
};

export interface AuthStore {
  user: User | null;
  isAuthenticated: boolean;
  authReady: boolean;
  apisList: ApiConnection[];
  MapsApiKey: string;
  selectedLayout:
    | "dashboard"
    | "catalog"
    | "table"
    | "timeline"
    | "grid"
    | "list"
    | "cards";
  setAuth: (user: any) => void;
  setAuthReady: (ready: boolean) => void;
  setApisList: (
    apis: ApiConnection[] | ((prev: ApiConnection[]) => ApiConnection[]),
  ) => void;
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
  updateApiUiConfig: (apiId: string, config: Partial<ToolUiConfig>) => void;
  updateApiDescription: (apiId: string, description: string) => void;
  setMapsApiKey: (key: string) => void;
  setSignupOnboardingDone: (done: boolean) => void;
  setSignupOnboardingStep: (step: number) => void;
  setOnboardingStep: (step: number) => void;
  completeDashboardStep: (completedStep: 1 | 2 | 3) => Promise<void>;
  isCompletingDashboardStep: boolean;
  clearAuth: () => void;
}
