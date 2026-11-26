import { JsonValue } from "./mcpjsonprimitive.types";
import { CollectionResult } from "./mcpcollection.types";
import { CapabilitiesResult } from "./mcpcapabilities.types";
import { PaginationResult } from "./mcppagination.types";
import { WidgetAudience } from "./widgetaudience.types";
import { PlatformType } from "./widgetplatform.types";

/**
 * A widget action button. `tool` is the registered MCP tool id the widget
 * invokes via `callTool(tool, { id })`. `requiresItem` marks actions that need
 * a specific record id; `requiresConfirmation`/`confirmationMessage` gate
 * destructive ones. Mirrors the frontend `WidgetAction` contract.
 */
export type WidgetEditableRole = "status" | "assignee" | "description";
export interface WidgetEditIdentifier { inputName: string; recordKeys: string[] }
export interface WidgetEditField {
  role: WidgetEditableRole;
  label: string;
  inputName: string;
  recordPath?: string;
  valuePath?: string;
  sourceKey?: string;
  format?: "text" | "number" | "text-document";
  documentVersion?: number;
  options?: Array<{ label: string; value: string | number }>;
}
export interface WidgetEditContract {
  identifiers: WidgetEditIdentifier[];
  fields: WidgetEditField[];
  refresh?: { tool: string; identifiers: WidgetEditIdentifier[] };
}

export interface WidgetDocumentEditBinding {
  inputName: string;
  role: "identifier" | "title" | "status" | "version";
  recordKeys: string[];
  valuePath?: string;
  increment?: number;
}
export interface WidgetDocumentEditContract {
  identifiers: WidgetEditIdentifier[];
  body: { inputName: string; recordPath?: string; valuePath?: string; representation?: string; representationPath?: string; format: "html" | "text" };
  bindings: WidgetDocumentEditBinding[];
  refresh?: { tool: string; identifiers: WidgetEditIdentifier[]; arguments?: Record<string, string | number | boolean> };
}

export type WidgetAction = {
  id: string;
  label: string;
  tool?: string;
  enabled?: boolean;
  requiresItem?: boolean;
  itemIdentifiers?: WidgetEditIdentifier[];
  requiresConfirmation?: boolean;
  confirmationMessage?: string;
  edit?: WidgetEditContract;
  documentEdit?: WidgetDocumentEditContract;
  streamUrl?: string;
};

export type GenericWidgetResult = {
  title: string;
  subtitle?: string;
  data: JsonValue;
  collection?: CollectionResult;
  capabilities?: CapabilitiesResult;
  pagination?: PaginationResult;
  actions?: WidgetAction[];
  metadata?: Record<string, JsonValue>;
  audience?: WidgetAudience;
  platformtype?: PlatformType;
};

export type McpContentItem = {
  type?: string;
  text?: string;
  [key: string]: unknown;
};

export type McpToolResultPayload = {
  structuredContent: GenericWidgetResult;
  content?: McpContentItem[];
  _meta?: Record<string, unknown>;
};
