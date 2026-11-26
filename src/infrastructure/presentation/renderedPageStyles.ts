const typographyStyles = `
  @import url("https://cdn.jsdelivr.net/npm/@fontsource/poppins@5.0.8/index.css");
  @import url("https://cdn.jsdelivr.net/npm/@fontsource/jost@5.0.8/index.css");

  body, p {
    font-family: "Poppins", Arial, sans-serif;
  }

  h1, h2, h3, h4, h5, h6 {
    font-family: "Jost", Arial, sans-serif;
  }
`;

export const oauthPageStyles = `
  ${typographyStyles}

  .oauth-page {
    background: #0f172a;
    color: #f8fafc;
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100vh;
    margin: 0;
  }

  .oauth-card {
    text-align: center;
    max-width: 420px;
    padding: 2rem;
    background: #1e293b;
    border-radius: 12px;
  }

  .oauth-card--success {
    padding: 2.5rem;
    border: 1px solid #334155;
  }

  .oauth-title--error {
    color: #f87171;
  }

  .oauth-title--success {
    color: #38bdf8;
    margin-top: 0;
  }

  .oauth-message {
    color: #94a3b8;
  }

  .oauth-message--success {
    line-height: 1.5;
  }

  .oauth-success-icon {
    font-size: 3rem;
    margin-bottom: 1rem;
    color: #22c55e;
  }

  .oauth-success-icon svg {
    width: 1em;
    height: 1em;
    vertical-align: middle;
  }
`;

// Email clients may strip <style> blocks or block web fonts. Keep the same
// declarations inline for compatibility, with Arial/sans-serif font fallbacks.
export const passwordResetEmailInlineStyles = {
  container: "font-family: 'Poppins', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background: #ffffff; border-radius: 8px;",
  heading: "font-family: 'Jost', Arial, sans-serif; color: #4F46E5;",
  paragraph: "font-family: 'Poppins', Arial, sans-serif;",
  code: "font-family: 'Poppins', Arial, sans-serif; font-size: 28px; font-weight: bold; letter-spacing: 4px; color: #111827; padding: 16px 24px; background: #F3F4F6; border-radius: 6px; display: inline-block; margin: 12px 0;",
  note: "font-family: 'Poppins', Arial, sans-serif; color: #6B7280; font-size: 14px;",
};

export const passwordResetEmailStyles = `
  ${typographyStyles}

  .password-reset-email { ${passwordResetEmailInlineStyles.container} }
  .password-reset-heading { ${passwordResetEmailInlineStyles.heading} }
  .password-reset-copy { ${passwordResetEmailInlineStyles.paragraph} }
  .password-reset-code { ${passwordResetEmailInlineStyles.code} }
  .password-reset-note { ${passwordResetEmailInlineStyles.note} }
`;

// Font resources continue to come from the existing shared widget assets.
export const genericWidgetShellStyles = `
  ${typographyStyles}

  /* Base reset */
  body {
    background: transparent;
    margin: 0;
    padding: 0;
  }

  /* Modern Shimmer Animation */
  @keyframes shimmer {
    0% { background-position: -1000px 0; }
    100% { background-position: 1000px 0; }
  }

  /* Light Mode (Default) */
  .skeleton-box {
    animation: shimmer 2.5s infinite linear;
    background: linear-gradient(to right, #f1f5f9 4%, #e2e8f0 25%, #f1f5f9 36%);
    background-size: 1000px 100%;
    border-radius: 8px;
  }

  /* Dark Mode Support */
  @media (prefers-color-scheme: dark) {
    .skeleton-box {
      background: linear-gradient(to right, rgba(255,255,255,0.05) 4%, rgba(255,255,255,0.1) 25%, rgba(255,255,255,0.05) 36%);
      background-size: 1000px 100%;
    }
  }

  .container {
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 20px;
    max-width: 100%;
    box-sizing: border-box;
  }

  .header-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .metrics-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 12px;
  }

  .list-group {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .skeleton-title {
    height: 28px;
    width: 35%;
    border-radius: 6px;
  }

  .skeleton-subtitle {
    height: 16px;
    width: 60%;
    border-radius: 4px;
  }

  .skeleton-metric {
    height: 90px;
  }

  .skeleton-row {
    height: 60px;
  }
`;
