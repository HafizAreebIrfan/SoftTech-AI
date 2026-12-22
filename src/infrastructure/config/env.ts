import path from "path";
import dotenv from "dotenv";

// Read launcher/host signals before dotenv can overwrite them. The mode is
// independent of .env; npm sets npm_lifecycle_event on both Windows and Linux.
const npmScript = process.env.npm_lifecycle_event;
const nodeEnv = process.env.NODE_ENV;
const onRender =
  process.env.RENDER === "true" ||
  Boolean(
    process.env.RENDER_SERVICE_ID ||
    process.env.RENDER_EXTERNAL_HOSTNAME ||
    process.env.RENDER_EXTERNAL_URL,
  );
const isDev =
  !onRender &&
  nodeEnv !== "production" &&
  npmScript !== "start" &&
  (npmScript === "dev" || npmScript === "server" || nodeEnv === "development");

// Render's widget settings come from the service environment, not a local .env.
const renderWidgetAssetsBaseUrl = process.env.WIDGET_ASSETS_BASE_URL;
const renderWidgetResourceVersion = process.env.WIDGET_RESOURCE_VERSION;
const envPath = path.resolve(process.cwd(), ".env");
dotenv.config({ path: envPath, override: true });

export interface IEnv {
  PORT: string | number;
  MONGO_URI: string;
  JWT_SECRET: string;
  CORS_ORIGINS: string[];
  SMTP_HOST?: string;
  SMTP_PORT?: number;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  MAIL_FROM?: string;
  GEMINI_API_KEY: string;
  OPENROUTER_API_KEY: string;
  GROQ_API_KEY: string;
  OAUTH_CALLBACK_URL: string;
  /** Public base URL of this backend (used for cross-platform import URLs). Optional — falls back to the request host when unset. */
  PUBLIC_BASE_URL?: string;
  VITE_GOOGLE_MAPS_API_KEY: string;
  GOOGLE_MAPS_API_KEY: string;
  isDev: boolean;
  WIDGET_ASSETS_DIR?: string;
  WIDGET_ASSETS_BASE_URL?: string;
  WIDGET_RESOURCE_VERSION?: string;
}

export const env: IEnv = {
  PORT: process.env.PORT || 4100,
  MONGO_URI: process.env.MONGO_URI || process.env.MONGODB_URI || "",
  JWT_SECRET: process.env.JWT_SECRET || "",
  CORS_ORIGINS: process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(",").map((origin) => origin.trim())
    : [
        "https://softtechai-app.vercel.app",
        "https://softtechhai.tech",
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:5175",
        "http://localhost:4000",
      ],
  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : undefined,
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASS: process.env.SMTP_PASS,
  MAIL_FROM: process.env.MAIL_FROM,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
  GROQ_API_KEY: process.env.GROQ_API_KEY,
  OAUTH_CALLBACK_URL:
    process.env.OAUTH_CALLBACK_URL ||
    "https://softtechhai.tech/api/oauth/callback",
  PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL || undefined,
  VITE_GOOGLE_MAPS_API_KEY: process.env.VITE_GOOGLE_MAPS_API_KEY,
  GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
  isDev,
  WIDGET_ASSETS_DIR: process.env.WIDGET_ASSETS_DIR || undefined,
  WIDGET_ASSETS_BASE_URL:
    (onRender
      ? renderWidgetAssetsBaseUrl
      : process.env.WIDGET_ASSETS_BASE_URL) || undefined,
  WIDGET_RESOURCE_VERSION:
    (onRender
      ? renderWidgetResourceVersion
      : process.env.WIDGET_RESOURCE_VERSION) || undefined,
};
