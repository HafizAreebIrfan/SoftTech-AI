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
