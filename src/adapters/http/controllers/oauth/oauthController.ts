import { Request, Response, NextFunction } from "express";
import { CompanyModel } from "../../../persistence/models/companies/register/companyinfo";
import {
  generateState,
  generateCodeVerifier,
  generateCodeChallenge,
  buildAuthorizationUrl,
} from "../../../../application/services/oauth/OAuthPkceService";
import {
  createTransaction,
  consumeTransaction,
} from "../../../persistence/mongo/oauth/oauthConnectionRepository";
import { exchangeAuthorizationCode } from "../../../../application/services/oauth/OAuthTokenService";
import { env } from "../../../../infrastructure/config/env";
import { resolveMcpUserId } from "../../../../infrastructure/middlewares/McpMiddleware/mcpUserAuthMiddleware";
import { oauthPageStyles } from "../../../../infrastructure/presentation/renderedPageStyles";
import { successIconMarkup } from "../../../../infrastructure/presentation/renderedPageIcons";

const TRANSACTION_TTL_MS = 10 * 60 * 1000; // 10 minutes
const ALLOWED_RETURN_HOSTS = new Set(["chatgpt.com", "chat.openai.com", "claude.ai", "gemini.google.com", "cursor.com"]);
const pendingReturnContext = new Map<string, { hostLabel: string; returnUrl?: string; expiresAt: number }>();

function resolveHostLabel(req: Request): string {
  const hint = String(req.query.hostClient || req.headers["x-ai-host"] || req.headers.referer || req.headers["user-agent"] || "").toLowerCase();
  if (hint.includes("claude") || hint.includes("anthropic")) return "Claude";
  if (hint.includes("cursor")) return "Cursor";
  if (hint.includes("gemini") || hint.includes("google")) return "Gemini";
  if (hint.includes("chatgpt") || hint.includes("openai")) return "ChatGPT";
  return "your AI assistant";
}

function validateReturnUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return undefined;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_RETURN_HOSTS.has(host)) return undefined;
    return parsed.href;
  } catch {
    return undefined;
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch] || ch));
}

/**
 * Creates or updates a test company in MongoDB configured with OAuth for instant Postman testing.
 * POST /api/oauth/test-seed
 */
export async function createTestOAuthCompanyController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const testCompany = await CompanyModel.findOneAndUpdate(
      { email: "testoauth@example.com" },
      {
        companyName: "Test OAuth Company",
        mcpSlug: "test-oauth-company",
        email: "testoauth@example.com",
        apis: [
          {
            name: "Test User API",
            baseUrl: "https://httpbin.org",
            endpoint: "/anything",
            method: "GET",
            authType: "oauth_user",
            oauth: {
              authorizationUrl: "https://httpbin.org/get",
              tokenUrl: "https://httpbin.org/post",
              clientId: "test_client_id_123",
              clientSecret: "test_client_secret_456",
              scopes: ["read", "write"],
            },
          },
        ],
      },
      { upsert: true, new: true },
    ).lean();

    const companyId = String((testCompany as any)._id);
    const apiId = "api_1";
    const host = process.env.OAUTH_CALLBACK_URL
      ? env.OAUTH_CALLBACK_URL.replace("/api/oauth/callback", "")
      : "http://localhost:4000";

    const authorizeUrl = `${host}/api/oauth/authorize?companyId=${companyId}&apiId=${apiId}`;

    res.status(200).json({
      success: true,
      message: "Test OAuth company created/updated successfully in MongoDB.",
      companyId,
      apiId,
      authorizeUrl,
      instructions: [
        "1. Open authorizeUrl in browser or send GET request in Postman (Turn auto-redirects OFF).",
        "2. Copy the 'state' parameter from the redirect URL.",
        "3. Test the callback endpoint: GET /api/oauth/callback?code=mock_code_123&state=<STATE>",
      ],
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Initiates the User OAuth 2.0 Authorization Code + PKCE flow.
 * GET /api/oauth/authorize?companyId=...&apiId=...
 */
export async function initiateUserOAuthController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const companyId = String(
      req.query.companyId || req.query.company_id || "",
    ).trim();
    const apiId = String(req.query.apiId || req.query.api_id || "").trim();
    const userId = resolveMcpUserId(req);

    if (!companyId || !apiId) {
      res.status(400).json({
        success: false,
        message:
          "Missing required query parameters: companyId and apiId are required.",
      });
      return;
    }

    const company = await CompanyModel.findById(companyId).lean();

    if (!company) {
      res.status(404).json({
        success: false,
        message: "Registered company not found.",
      });
      return;
    }

    const apis = (company as any).apis ?? [];
    const api = apis.find(
      (a: any, idx: number) =>
        String(a._id || "") === apiId ||
        String(a.name || "") === apiId ||
        `api_${idx + 1}` === apiId,
    );

    if (!api) {
      res.status(404).json({
        success: false,
        message: `API "${apiId}" not found for company "${company.companyName}".`,
      });
      return;
    }

    const oauth = api.oauth;

    if (
      !oauth ||
      !oauth.authorizationUrl ||
      !oauth.clientId ||
      !oauth.tokenUrl
    ) {
      res.status(400).json({
        success: false,
        message: `OAuth configuration for API "${api.name || apiId}" is incomplete.`,
      });
      return;
    }

    const state = generateState();
    const codeVerifier = generateCodeVerifier();
    const codeChallenge = generateCodeChallenge(codeVerifier);
    const redirectUri = env.OAUTH_CALLBACK_URL;
    const expiresAt = new Date(Date.now() + TRANSACTION_TTL_MS);

    const hostLabel = resolveHostLabel(req);
    const returnUrl = validateReturnUrl(req.query.returnUrl ?? req.query.redirectUrl);
    for (const [k, v] of pendingReturnContext.entries()) {
      if (v.expiresAt <= Date.now()) pendingReturnContext.delete(k);
    }
    pendingReturnContext.set(state, { hostLabel, returnUrl, expiresAt: expiresAt.getTime() });

    await createTransaction({
      state,
      companyId: String((company as any)._id),
      apiId,
      userId,
      codeVerifier,
      redirectUri,
      expiresAt,
    });

    const targetUrl = buildAuthorizationUrl({
      authorizationUrl: oauth.authorizationUrl,
      clientId: oauth.clientId,
      redirectUri,
      state,
      codeChallenge,
      scopes: Array.isArray(oauth.scopes)
        ? oauth.scopes
        : typeof oauth.scope === "string"
          ? oauth.scope.split(" ")
          : [],
    });

    res.redirect(targetUrl);
  } catch (error) {
    next(error);
  }
}

/**
 * Handles the OAuth authorization callback from the company's OAuth provider.
 * GET /api/oauth/callback?code=...&state=...
 */
export async function handleOAuthCallbackController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const code = String(req.query.code || "").trim();
    const state = String(req.query.state || "").trim();
    const oauthError = req.query.error;

    if (oauthError) {
      const desc = req.query.error_description || "Authorization was declined.";
      res.status(400).send(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>Authorization Failed</title>
            <style>${oauthPageStyles}</style>
          </head>
          <body class="oauth-page">
            <div class="oauth-card">
              <h2 class="oauth-title--error">Authorization Failed</h2>
              <p class="oauth-message">${String(desc)}</p>
            </div>
          </body>
        </html>
      `);
      return;
    }

    if (!state || !code) {
      res.status(400).send("Invalid callback request: missing code or state.");
      return;
    }

    const transaction = await consumeTransaction(state);

    if (!transaction) {
      res
        .status(400)
        .send(
          "Invalid or expired OAuth state. Please initiate authorization again.",
        );
      return;
    }

    const company = await CompanyModel.findById(transaction.companyId).lean();

    if (!company) {
      res.status(404).send("Associated company not found.");
      return;
    }

    const apis = (company as any).apis ?? [];
    const api = apis.find(
      (a: any, idx: number) =>
        String(a._id || "") === transaction.apiId ||
        String(a.name || "") === transaction.apiId ||
        `api_${idx + 1}` === transaction.apiId,
    );

    if (!api || !api.oauth || !api.oauth.tokenUrl || !api.oauth.clientId) {
      res.status(400).send("API OAuth configuration unavailable.");
      return;
    }

    await exchangeAuthorizationCode({
      tokenUrl: api.oauth.tokenUrl,
      clientId: api.oauth.clientId,
      clientSecret: api.oauth.clientSecret,
      code,
      redirectUri: transaction.redirectUri,
      codeVerifier: transaction.codeVerifier,
      companyId: transaction.companyId,
      apiId: transaction.apiId,
      userId: transaction.userId,
    });

    const returnContext = pendingReturnContext.get(state);
    if (returnContext) pendingReturnContext.delete(state);
    const hostLabel = returnContext?.hostLabel || resolveHostLabel(req);
    const returnUrl = returnContext?.returnUrl;

    res.status(200).send(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Authorization Complete</title>
          <style>${oauthPageStyles}</style>
        </head>
        <body class="oauth-page">
          <div class="oauth-card oauth-card--success">
            <div class="oauth-success-icon">${successIconMarkup}</div>
            <h2 class="oauth-title--success">Authorization Successful</h2>
            <p class="oauth-message oauth-message--success">Your account has been connected. You can now close this window and return to ${escapeHtml(hostLabel)}.</p>
            ${returnUrl ? `<p><a class="oauth-return-link" href="${escapeHtml(returnUrl)}">Return to ${escapeHtml(hostLabel)}</a></p>` : ""}
          </div>
        </body>
      </html>
    `);
  } catch (error) {
    next(error);
  }
}
