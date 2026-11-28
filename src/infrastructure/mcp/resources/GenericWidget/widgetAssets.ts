import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { env } from "../../../config/env";

const PRODUCTION_WIDGET_BASE_URL = "https://softtech-ai-app.onrender.com";
const LOCAL_WIDGET_ASSETS_DIR = env.isDev
  ? path.resolve(env.WIDGET_ASSETS_DIR || "../SoftTech-AI/dist")
  : undefined;
const FETCH_TIMEOUT_MS = 8_000;

export const configuredWidgetVersion = env.WIDGET_RESOURCE_VERSION
  ?.trim()
  .slice(0, 80)
  .replace(/[^a-zA-Z0-9._-]/g, "-") || undefined;

type AssetName = "widget.js" | "widget.css";
type WidgetAssets = { javascript: string; css: string; origin?: string };
type LocalWidget = WidgetAssets & { version: string };

let latestLocalWidget: LocalWidget | undefined;
let versionedProductionWidget: Promise<WidgetAssets> | undefined;

function requireAssetText(asset: AssetName, body: string) {
  const start = body.trimStart();
  if (!start || start.startsWith("<")) {
    throw new Error(`Widget asset ${asset} is empty or is an HTML page`);
  }
  return body;
}

function readLocalAsset(asset: AssetName) {
  try {
    return requireAssetText(asset, readFileSync(path.join(LOCAL_WIDGET_ASSETS_DIR, asset), "utf8"));
  } catch (error) {
    throw new Error(
      `Local widget asset ${asset} is unavailable in ${LOCAL_WIDGET_ASSETS_DIR}. Run npm run build:widget in the frontend first.`,
      { cause: error },
    );
  }
}

export function captureLocalWidget(): LocalWidget {
  const javascript = readLocalAsset("widget.js");
  const css = readLocalAsset("widget.css");
  const fingerprint = createHash("sha256")
    .update(`${javascript.length}:`).update(javascript).update(css)
    .digest("hex").slice(0, 20);
  const version = `local-${fingerprint}`;
  // Reuse the latest pair; an older pair lives only as long as a session that
  // registered it. Read both files so CSS-only rebuilds also change the URI.
  if (latestLocalWidget?.version !== version) latestLocalWidget = { javascript, css, version };
  return latestLocalWidget;
}

function productionBaseUrl() {
  try {
    const url = new URL(env.WIDGET_ASSETS_BASE_URL || PRODUCTION_WIDGET_BASE_URL);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
      throw new Error("Invalid static asset URL");
    }
    if (!url.pathname.endsWith("/")) url.pathname += "/";
    return url;
  } catch {
    throw new Error("WIDGET_ASSETS_BASE_URL must be an HTTP(S) static directory URL without credentials, query, or fragment");
  }
}

const acceptedMimeTypes: Record<AssetName, readonly string[]> = {
  "widget.js": ["text/javascript", "application/javascript", "text/ecmascript", "application/ecmascript"],
  "widget.css": ["text/css"],
};

async function fetchWidgetAsset(baseUrl: URL, asset: AssetName) {
  const url = new URL(asset, baseUrl);
  if (configuredWidgetVersion) url.searchParams.set("v", configuredWidgetVersion);
  const response = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    redirect: "error",
  });
  const contentType = response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (!response.ok || !acceptedMimeTypes[asset].includes(contentType)) {
    void response.body?.cancel().catch(() => {});
    throw new Error(!response.ok
      ? `Widget asset ${asset} returned HTTP ${response.status}`
      : `Widget asset ${asset} has unexpected Content-Type ${contentType || "(missing)"}`);
  }
  return requireAssetText(asset, await response.text());
}

async function fetchProductionWidget(): Promise<WidgetAssets> {
  const baseUrl = productionBaseUrl();
  const [javascript, css] = await Promise.all([
    fetchWidgetAsset(baseUrl, "widget.js"),
    fetchWidgetAsset(baseUrl, "widget.css"),
  ]);
  return { javascript, css, origin: baseUrl.origin };
}

export function loadProductionWidget(): Promise<WidgetAssets> {
  if (!configuredWidgetVersion) return fetchProductionWidget();
  // A configured release stays pinned once fetched; don't cache a failure.
  return versionedProductionWidget ??= fetchProductionWidget().catch((error) => {
    versionedProductionWidget = undefined;
    throw error;
  });
}
