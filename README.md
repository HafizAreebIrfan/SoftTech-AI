# OpenAI submission packages

Customers prepare a package in **Company dashboard → Settings → MCP & Integrations**. The customer supplies the verified publisher name, listing, public links and logo; SoftTech AI is the generator, not the default publisher. Working drafts can omit required values. Submission exports enforce directory field limits and require a public HTTPS MCP URL, resolved access configuration and confirmation of publishing rights. Neither export writes company records, calls a tool, uploads the package or publishes it.

`PUBLIC_BASE_URL` sets the origin of the existing `/mcp/<slug>` route. `OPENAI_MCP_AUTH_CONFIG_JSON` is an optional **server-side, slug-keyed declaration** for deployments where the access policy cannot be established from registration alone. Use only non-secret MCP deployment settings with the exact canonical MCP resource. For example, a service deliberately exposed without client sign-in can be declared as `{"sample-service":{"type":"none","resource":"https://gateway.example/mcp/sample-service"}}`. Do not use `none` to hide an end-user sign-in requirement. A declaration describes an already deployed access policy; it does not install OAuth, verify token audiences, or change which tools are accessible.

For OAuth, use the MCP client's actual registration mode, not the client SoftTech AI uses to call an upstream API. A slug-scoped declaration can opt in to the company’s saved **MCP-facing** issuer, authorization URL, token URL and scopes once the operator has confirmed that the deployed server uses them for that exact resource. For example (illustrative public values, not deployment settings):

```json
{
  "sample-service": {
    "type": "mixed",
    "resource": "https://gateway.example/mcp/sample-service",
    "useRegisteredOAuthEndpoints": true,
    "client": { "mode": "dcr" }
  }
}
```

Choose `oauth` instead of `mixed` if every workflow requires sign-in, and choose `dcr` **only** if the real provider supports dynamic client registration. A provided MCP client or CIMD can also be declared. The server-side configuration can alternatively supply the exact issuer/endpoints directly. `useRegisteredOAuthEndpoints` is an exporter setting, not a manifest field. Per-API OAuth grant types inform the report but neither an upstream client ID nor a secret is copied. With no explicit deployment declaration, a nonempty catalog of explicitly no-auth APIs can produce `none`; incomplete, conflicting, service-credential or per-user configurations remain unresolved rather than defaulting to public access.

Each download includes editable starter cases in `plugin.json` under `extensions["com.openai"].review.test_cases`. The positive case uses a name from the company's registered tools when one is available; the negative case asks for an explanation without a tool call. These are untested examples, not results. Before initial review, replace the starter wording with reproducible prompts, finish exactly five positive and three negative cases, and run them. On later uploads, keep your finalized cases rather than replacing them with newly generated starters.

Keep application secrets, upstream API keys/tokens and reviewer credentials out of manifests, the report and configuration examples. The archive includes `SUBMISSION_GUIDE.md`, a review-case worksheet and a report with the remaining publisher tasks. OpenAI’s [package guide](https://developers.openai.com/plugins/build/plugins#configure-mcp-authentication) documents per-server `extensions.com.openai.auth`; the bundled Agent Plugins 1.0.0 MCP schema rejects that property. The report distinguishes the base schema check from the required OpenAI portal check.

# MCP widget assets

- **Local development:** Run `npm run build:widget` in the frontend and `npm run dev` in the backend. The backend reads `widget.js` and `widget.css` from `../SoftTech-AI/dist` by default. Set `WIDGET_ASSETS_DIR` only if your local frontend build is elsewhere. The `npm run server` alias or an explicit `NODE_ENV=development` in the launch environment also selects local mode; `.env` alone does not. Rebuild and start a new MCP session to get a new content-based resource URI.
- **Production and Render:** `npm start` and launches without an explicit development signal use hosted assets. Render always uses hosted assets, even with development flags or a valid Windows `WIDGET_ASSETS_DIR`. A hosted fetch failure never falls back to local files. Publish both widget files to `https://softtech-ai-app.onrender.com` with the correct content types. To use a different trusted HTTP(S) static directory, set `WIDGET_ASSETS_BASE_URL` on the backend, not in customer or tool parameters. On Render, set it and `WIDGET_RESOURCE_VERSION` in the service environment; local `.env` values for these settings are ignored.
- **Resource IDs:** Production advertises `ui://generic/widgets.html` by default. For a release that needs to invalidate cached host HTML, set `WIDGET_RESOURCE_VERSION` to a new release value after publishing the matching frontend files. The backend then advertises a versioned URI and keeps `ui://generic/widgets.html` readable as an alias. These IDs are internal to MCP; they are not connector URLs. Refresh or reconnect the app at the intended backend URL if the host still lists an old resource.

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```
