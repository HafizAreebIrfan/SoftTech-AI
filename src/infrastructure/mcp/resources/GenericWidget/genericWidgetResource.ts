import {
  registerAppResource,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { ICompany } from "../../../../domain/types/company.types";
import { genericWidgetShellStyles } from "../../../presentation/renderedPageStyles";
import { env } from "../../../../infrastructure/config/env";
import { statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

const DEVELOPMENT_PUBLIC_BASE_URL =
  env.PUBLIC_BASE_URL || "https://scone-hatchling-relenting.ngrok-free.dev";
const LOCAL_WIDGET_ASSETS_DIR = path.resolve(
  env.WIDGET_ASSETS_DIR || "H:/SoftTech AI/Code/SoftTechAI/SoftTech-AI/dist",
);
const PRODUCTION_WIDGET_BASE_URL = "https://softtech-ai-app.onrender.com";
const PRODUCTION_WIDGET_SERVER_URL = "https://softtech-ai.onrender.com";
const WIDGET_BASE_URL = env.isDev ? undefined : PRODUCTION_WIDGET_BASE_URL;
const WIDGET_SERVER_URL = env.isDev
  ? DEVELOPMENT_PUBLIC_BASE_URL
  : PRODUCTION_WIDGET_SERVER_URL;
const defaultResourceVersion = env.isDev
  ? (() => {
      try {
        return `local-${Math.trunc(statSync(path.join(LOCAL_WIDGET_ASSETS_DIR, "widget.js")).mtimeMs)}`;
      } catch {
        return "local-missing";
      }
    })()
  : "production";
const resourceVersion = String(
  env.WIDGET_RESOURCE_VERSION || defaultResourceVersion,
).replace(/[^a-zA-Z0-9._-]/g, "-");
const LEGACY_GENERIC_WIDGET_RESOURCE_URI = "ui://generic/widgets.html";
export const GENERIC_WIDGET_RESOURCE_URI = env.isDev
  ? `ui://generic/widgets-${resourceVersion}.html`
  : LEGACY_GENERIC_WIDGET_RESOURCE_URI;

export const resolveGenericWidgetResourceUri = (savedUri?: string) =>
  env.isDev ? GENERIC_WIDGET_RESOURCE_URI : savedUri || GENERIC_WIDGET_RESOURCE_URI;

const loadWidgetAsset = async (asset: "widget.js" | "widget.css") => {
  if (env.isDev) {
    try {
      return await readFile(path.join(LOCAL_WIDGET_ASSETS_DIR, asset), "utf8");
    } catch (error) {
      throw new Error(
        `Local widget asset ${asset} is unavailable in ${LOCAL_WIDGET_ASSETS_DIR}. Run the frontend widget build first.`,
        { cause: error },
      );
    }
  }

  const response = await fetch(`${PRODUCTION_WIDGET_BASE_URL}/${asset}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new Error(`Widget asset ${asset} returned ${response.status}`);
  }
  return response.text();
};

export const registerGenericWidgetResources = (
  server: any,
  company: ICompany,
) => {
  const widgetResource = registerAppResource(
    server,
    "Widgets",
    GENERIC_WIDGET_RESOURCE_URI,
    {
      description: "Interactive Widgets visualizer.",
    },
    async (uri) => {
      const [HTML, CSS] = await Promise.all([
        loadWidgetAsset("widget.js"),
        loadWidgetAsset("widget.css"),
      ]);
      const widgetHtml = `
  <!DOCTYPE html>
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <title>Generic Widget</title>
      <style>
        ${CSS}
        ${genericWidgetShellStyles}
      </style>
    </head>
    <body>
      <div id="root">
        <div class="container">

          <!-- Title & Subtitle Skeleton -->
          <div class="header-group">
            <div class="skeleton-box skeleton-title"></div>
            <div class="skeleton-box skeleton-subtitle"></div>
          </div>

          <!-- Top Metrics / Cards Skeleton -->
          <div class="metrics-grid">
            <div class="skeleton-box skeleton-metric"></div>
            <div class="skeleton-box skeleton-metric"></div>
            <div class="skeleton-box skeleton-metric"></div>
          </div>

          <!-- List / Table Skeleton -->
          <div class="list-group">
            <div class="skeleton-box skeleton-row"></div>
            <div class="skeleton-box skeleton-row"></div>
            <div class="skeleton-box skeleton-row"></div>
          </div>

        </div>
      </div>
      <script type="module">${HTML}</script>
    </body>
  </html>
`;

      const customConnectDomains: string[] = [];
      (company.apis || []).forEach((api: any) => {
        if (api.baseUrl) {
          try {
            customConnectDomains.push(new URL(api.baseUrl).origin);
          } catch {}
        }
        if (api.streamUrl) {
          try {
            customConnectDomains.push(new URL(api.streamUrl).origin);
          } catch {
            customConnectDomains.push(api.streamUrl);
          }
        }
        if (api.webCheckoutUrl) {
          try {
            customConnectDomains.push(new URL(api.webCheckoutUrl).origin);
          } catch {}
        }
      });

      const connectDomains = Array.from(
        new Set([
          ...(WIDGET_BASE_URL ? [WIDGET_BASE_URL] : []),
          WIDGET_SERVER_URL,
          ...customConnectDomains,
        ]),
      );

      // Origins the widget is allowed to navigate to via window.openai
      // openExternal / setOpenInAppUrl. Only the company's registered deep
      // links are allow-listed; templates may contain {placeholder} tokens,
      // which the WHATWG URL parser tolerates in the path/query.
      const authStrategy = (company as any).authStrategy || {};
      const redirectDomains = Array.from(
        new Set(
          [
            authStrategy.shopCatalogUrl,
            authStrategy.productItemUrlTemplate,
            authStrategy.globalCheckoutUrl,
          ].reduce<string[]>((acc, raw) => {
            if (typeof raw === "string" && raw) {
              try {
                acc.push(new URL(raw).origin);
              } catch {}
            }
            return acc;
          }, []),
        ),
      );

      const resourceDomains = Array.from(
        new Set([
          ...(WIDGET_BASE_URL ? [WIDGET_BASE_URL] : []),
          WIDGET_SERVER_URL,
          "https://fonts.googleapis.com",
          "https://fonts.gstatic.com",
          "https://cdn.jsdelivr.net",
          "https://*.basemaps.cartocdn.com",
          "https://basemaps.cartocdn.com",
          "https://*.tile.openstreetmap.org",
          "https://tile.openstreetmap.org",
          "https://images.unsplash.com",
          "https://cdn.dummyjson.com",
          "https://i.ibb.co",
          "https://cf.bstatic.com",
          "https://*.bstatic.com",
          "https://*.booking.com",
          ...customConnectDomains,
          ...redirectDomains,
        ]),
      );

      return {
        contents: [
          {
            uri: uri.href,

            mimeType: RESOURCE_MIME_TYPE,
            text: widgetHtml,
            _meta: {
              "openai/outputTemplate": GENERIC_WIDGET_RESOURCE_URI,
              "openai/widgetAccessible": true,
              "openai/widgetDescription": "Interactive business records from the connected company's tools. Work items show a compact summary with returned status, priority, assignee and labels; supported edits are available inside the widget. Documents show returned content and explicit operation outcomes. When this widget is visible, do not create a duplicate record card or repeat its summary. Use conversational text for an explicitly requested description, explanation, comparison or report. If the widget is unavailable, summarize the returned business data in text.",
              "openai/toolInvocation/invoking": "Loading...",
              "openai/toolInvocation/invoked": "Loaded",
              ui: {
                // Host-specific origins are optional; let each host choose its sandbox.
                prefersBorder: true,
                csp: {
                  connectDomains,
                  resourceDomains,
                },
              },
              // Legacy ChatGPT CSP key: the only place redirect_domains is
              // honored (ui.csp does not support it). Emitted only when the
              // company registered at least one deep link. connect/resource are
              // mirrored so nothing is lost if the host reads this key instead.
              ...(redirectDomains.length > 0
                ? {
                    "openai/widgetCSP": {
                      connect_domains: connectDomains,
                      resource_domains: resourceDomains,
                      redirect_domains: redirectDomains,
                    },
                  }
                : {}),
            },
          },
        ],
      };
    },
  );

  if (env.isDev) {
    const aliases = new Set([LEGACY_GENERIC_WIDGET_RESOURCE_URI]);
    for (const api of company.apis || []) {
      const savedUri = api.mcpResourceUri;
      // Only this company's saved generic widget URIs may become aliases.
      if (
        typeof savedUri === "string" &&
        /^ui:\/\/generic\/widgets(?:-[a-zA-Z0-9._-]+)?\.html$/.test(savedUri)
      ) {
        aliases.add(savedUri);
      }
    }
    aliases.delete(GENERIC_WIDGET_RESOURCE_URI);
    for (const alias of aliases) {
      registerAppResource(
        server,
        "Widgets (legacy alias)",
        alias,
        {
          description: "Interactive Widgets visualizer.",
        },
        widgetResource.readCallback,
      );
    }
  }
};
