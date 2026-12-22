import { useState, type FC } from "react";
import { CheckIcon, ClipboardIcon, KeyIcon } from "../../../assets/icons";
import { env } from "../../../infrastructure/config/env";
import type { OAuthCallbackGuideProps } from "../../../interfaces/common/oauthCallbackGuide.interface";
import styles from "../../../styles/oauthCallbackGuide.module.css";

export function getSoftTechOAuthCallbackUrl(): string {
  const base = (env.isDev ? env.apiBaseUrlLocal : env.apiBaseUrl).replace(/\/+$/, "");
  return `${base}/api/oauth/callback`;
}

export const OAuthCallbackGuide: FC<OAuthCallbackGuideProps> = ({ compact = false }) => {
  const [copied, setCopied] = useState(false);
  const callbackUrl = getSoftTechOAuthCallbackUrl();

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(callbackUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  return (
    <section
      className={`${styles.guide} ${compact ? styles.compact : ""}`}
      aria-label="OAuth Redirect URI setup guide"
    >
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <KeyIcon size={15} />
          <h4 className={styles.title}>OAuth Redirect / Callback URL</h4>
        </div>
      </div>

      <div className={styles.urlRow}>
        <code className={styles.urlBox} data-testid="oauth-callback-url">
          {callbackUrl}
        </code>
        <button type="button" className={styles.copyBtn} onClick={handleCopy}>
          {copied ? <CheckIcon size={13} /> : <ClipboardIcon size={13} />}
          {copied ? "Copied" : "Copy URL"}
        </button>
      </div>

      <ol className={styles.steps}>
        <li>
          <strong>Using an OAuth provider (Auth0, Clerk, Google, GitHub, Atlassian, etc.):</strong>{" "}
          Paste the Callback URL above into your OAuth app&apos;s <strong>Allowed Redirect URIs</strong>.
        </li>
        <li>
          <strong>Using a custom backend:</strong> Expose your <strong>Authorize</strong> endpoint,{" "}
          <code>POST /oauth/token</code> (<code>authorization_code</code> &amp; <code>refresh_token</code>), and{" "}
          <code>/.well-known/oauth-authorization-server</code>. SoftTech AI already serves{" "}
          <code>/.well-known/oauth-protected-resource</code> for your MCP server.
        </li>
        <li>
          Enter your <strong>Authorization URL</strong>, <strong>Token URL</strong>,{" "}
          <strong>Client ID</strong>, and <strong>Client Secret</strong> so ChatGPT, Claude, Cursor, and Gemini can authorize users.
        </li>
      </ol>
    </section>
  );
};
