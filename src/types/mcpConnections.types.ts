import type { OpenAiPluginInput } from "../adapters/api/integrationApiAdapter";

export type McpClient = "claude" | "cursor" | "claude-code" | "gemini";
export type OpenAiTextFieldKey = Exclude<keyof OpenAiPluginInput, "defaultPrompt" | "logoPng">;
