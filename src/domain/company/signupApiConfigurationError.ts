import type { SignupApiFailure, SignupApiIssue } from "../../interfaces/auth/signupRecovery.interface";

export class SignupApiConfigurationError extends Error {
  constructor(message: string, readonly issues: SignupApiIssue[]) {
    super(message);
    this.name = "SignupApiConfigurationError";
  }
}

const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;

const displayText = (value: unknown) => typeof value === "string"
  ? value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 360) : "";

export function readSignupApiConfigurationError(payload: unknown): SignupApiConfigurationError | undefined {
  const data = asRecord(payload);
  if (data?.code !== "API_CONFIGURATION_ERROR" || !Array.isArray(data.issues)) return;
  const issues = new Map<number, SignupApiIssue>();
  for (const item of data.issues.slice(0, 200)) {
    const issue = asRecord(item);
    const apiIndex = issue?.apiIndex;
    const message = displayText(issue?.message);
    if (typeof apiIndex === "number" && Number.isSafeInteger(apiIndex) && apiIndex >= 0 && message && !issues.has(apiIndex)) {
      issues.set(apiIndex, { apiIndex, message });
    }
  }
  return new SignupApiConfigurationError(displayText(data.message) || "Some API configurations need attention.", [...issues.values()]);
}

export function signupApiFailure(error: unknown, apiCount: number, fallback: string): SignupApiFailure {
  if (error instanceof SignupApiConfigurationError) return { message: error.message, issues: error.issues.filter(({ apiIndex }) => apiIndex < apiCount) };
  if (error instanceof Error && /API identity is ambiguous|An API identity appears more than once/i.test(error.message)) {
    return { message: "The server could not match an API to a single saved definition. Review the API configuration before retrying.", issues: [] };
  }
  return { message: fallback, issues: [] };
}

export const signupApiAnchor = (apiIndex: number) => `signup-api-${apiIndex + 1}`;
