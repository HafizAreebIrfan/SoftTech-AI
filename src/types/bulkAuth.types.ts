export type BulkAuthTypeOption =
  | "No Auth"
  | "API Key"
  | "Bearer Token"
  | "Basic Auth"
  | "OAuth 2.0"
  | "User OAuth";

export type BulkAuthTarget =
  | { apiId: string; mcpToolName?: never }
  | { mcpToolName: string; apiId?: never };

export interface BulkAuthOAuthPayload {
  clientId: string;
  tokenUrl: string;
  authorizationUrl?: string;
  scopes: string[];
  flow: "client_credentials" | "authorization_code";
  clientSecret?: string;
}

export interface BulkAuthHeaderPayload {
  key: string;
  value: string;
  isDynamic: false;
}

export interface BulkAuthChanges {
  authType: BulkAuthTypeOption;
  requiresAuth: boolean;
  authHeader?: string;
  apiKey?: string;
  bearerToken?: string;
  headers?: BulkAuthHeaderPayload[];
  oauth?: BulkAuthOAuthPayload;
  clearCredentials?: boolean;
}
