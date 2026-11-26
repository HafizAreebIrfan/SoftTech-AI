const SECRET_VALUE_KEY = /^(password|passwd|passwordResetOTP|passwordResetOTPExpires|apiKey|apiKeyVal|bearerToken|oauthClientSecret|clientSecret|basicPassword|apiCredentials|refreshToken|accessToken|cookie|authorization)$/i;
const SENSITIVE_HEADER_NAME = /(authorization|auth|token|api[-_ ]?key|secret|credential|cookie)/i;
const SENSITIVE_HEADER_TEXT = /((?:authorization|x-[a-z0-9-]*(?:auth|token|key)|api[-_ ]?key|cookie|set-cookie)\s*[:=]\s*)([^,;\]\r\n]+)/gi;

const markSecret = (flags: Record<string, boolean>, key: string, value: unknown) => {
  if (value === undefined || value === null || value === "") return;
  if (/api.?key|auth.?header|authorization/i.test(key)) flags.hasApiKey = true;
  else if (/bearer|access.?token|refresh.?token/i.test(key)) flags.hasBearerToken = true;
  else if (/oauth|client.?secret/i.test(key)) flags.hasOAuthSecret = true;
  else if (/basic|password|credential/i.test(key)) flags.hasBasicCredentials = true;
};

const sanitizeHeaderString = (value: string): string => {
  const trimmed = value.trim();
  if (/^[\[{]/.test(trimmed)) {
    try {
      return JSON.stringify(sanitizeCompanyForClient(JSON.parse(trimmed)));
    } catch {
      // Non-JSON header strings are redacted below.
    }
  }
  return value.replace(SENSITIVE_HEADER_TEXT, "$1[REDACTED]");
};

export const sanitizeCompanyForClient = (value: unknown): any => {
  const source: any = value && typeof (value as any).toObject === "function"
    ? (value as any).toObject()
    : value;

  const visit = (input: any, parentKey = ""): any => {
    if (input instanceof Date) return input.toISOString();
    if (input && typeof input.toHexString === "function") return input.toHexString();
    if (Array.isArray(input)) return input.map((entry) => visit(entry, parentKey));
    if (typeof input === "string") {
      return parentKey === "headers" ? sanitizeHeaderString(input) : input;
    }
    if (!input || typeof input !== "object") return input;

    const prototype = Object.getPrototypeOf(input);
    if (prototype && prototype !== Object.prototype && typeof input.toString === "function") {
      const text = input.toString();
      if (text && text !== "[object Object]") return text;
    }

    const clean: Record<string, unknown> = {};
    const flags: Record<string, boolean> = {};
    const headerName = typeof input.key === "string"
      ? input.key
      : typeof input.name === "string"
        ? input.name
        : "";

    for (const [key, child] of Object.entries(input)) {
      const isSensitiveHeaderValue =
        key === "value" && SENSITIVE_HEADER_NAME.test(headerName);
      if (SECRET_VALUE_KEY.test(key) || isSensitiveHeaderValue) {
        markSecret(flags, isSensitiveHeaderValue ? headerName : key, child);
        continue;
      }
      clean[key] = visit(child, key);
    }
    return { ...clean, ...flags };
  };

  return visit(source);
};
