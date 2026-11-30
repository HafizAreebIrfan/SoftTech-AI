import type { OpenAiPluginInput } from "../adapters/api/integrationApiAdapter";

export type McpClient =
  | "chatgpt"
  | "claude"
  | "cursor"
  | "claude-code"
  | "gemini";
export type OpenAiFormValues = Omit<
  OpenAiPluginInput,
  "mode" | "defaultPrompt"
>;
export type OpenAiFormField = keyof OpenAiFormValues;
export type OpenAiTextFieldKey = Exclude<
  OpenAiFormField,
  "category" | "logoPng" | "publishingRightsConfirmed"
>;
export type OpenAiFieldErrors = Partial<Record<OpenAiFormField, string>>;
