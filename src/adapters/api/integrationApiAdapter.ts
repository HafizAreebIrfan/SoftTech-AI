import { get, postDownload } from "./httpClient";

export type OpenAiExportMode = "submission" | "draft";
export type OpenAiCategory = "Productivity" | "Creativity" | "Developer Tools" | "Business & Operations" | "Data & Analytics" | "Communication" | "Education & Research" | "Security" | "Finance" | "Healthcare" | "Travel" | "Entertainment" | "Other";

export interface OpenAiPluginInput {
  mode: OpenAiExportMode;
  publishingRightsConfirmed?: boolean;
  name?: string;
  version?: string;
  displayName?: string;
  shortDescription?: string;
  longDescription?: string;
  developerName?: string;
  websiteURL?: string;
  supportURL?: string;
  privacyPolicyURL?: string;
  termsOfServiceURL?: string;
  category?: OpenAiCategory;
  demoRecordingUrl?: string;
  releaseNotes?: string;
  defaultPrompt?: string[];
  logoPng?: string;
}

export type OpenAiFinalTextLimits = Record<"name" | "version" | "displayName" | "shortDescription" | "longDescription" | "developerName" | "websiteURL" | "supportURL" | "privacyPolicyURL" | "termsOfServiceURL", number>;

export interface OpenAiPackagePreview {
  mcpUrl: string;
  packageName: string;
  requirements: {
    finalLimits: OpenAiFinalTextLimits & { defaultPrompt?: { count: number; characters: number } };
    categories: OpenAiCategory[];
    reviewInputLimits?: { demoRecordingUrl: number; releaseNotes: number };
    logo?: { maxBytes: number; minDimension: number; maxDimension: number; square: boolean; format: string };
  };
  authStatus: {
    status: "unresolved" | "deployment_configured";
    type?: "none" | "oauth" | "mixed";
    source?: string;
    runtimeTested: false;
    clientMode?: "provided" | "dcr" | "cimd";
    warnings: Array<{ code: string; message: string }>;
  };
}

export type IntegrationArtifactTarget = "manifest" | "gemini";

export interface GeminiMcpServerConfiguration {
  httpUrl: string;
  timeout?: number;
}

export interface GeminiMcpConfiguration {
  mcpServers: Record<string, GeminiMcpServerConfiguration>;
}

const integrationHubUrl = (baseUrl: string, mcpSlug: string): string => {
  const base = baseUrl.replace(/\/+$/, "");
  const slug = encodeURIComponent(mcpSlug.trim().toLowerCase());
  return `${base}/api/integration/${slug}`;
};

export const integrationApiAdapter = {
  async getOpenAiPreview(baseUrl: string, companyId: string): Promise<OpenAiPackagePreview> {
    const response = await get(`${baseUrl.replace(/\/+$/, "")}/api/companies/${encodeURIComponent(companyId)}/openai-plugin-package`, { silent: true, skipRedirect: true });
    const data = response?.data;
    if (!response?.success || typeof data?.mcpUrl !== "string" || !data.mcpUrl || typeof data.packageName !== "string" ||
        !data.requirements?.finalLimits || !Array.isArray(data.requirements.categories) || !data.requirements.categories.length ||
        !["unresolved", "deployment_configured"].includes(data.authStatus?.status) || !Array.isArray(data.authStatus.warnings)) {
      throw new Error("Could not load OpenAI package information.");
    }
    return data;
  },

  downloadOpenAiPackage(baseUrl: string, companyId: string, payload: OpenAiPluginInput, signal?: AbortSignal) {
    return postDownload(`${baseUrl.replace(/\/+$/, "")}/api/companies/${encodeURIComponent(companyId)}/openai-plugin-package`, payload, signal);
  },

  artifactUrl(
    baseUrl: string,
    mcpSlug: string,
    target: IntegrationArtifactTarget,
    download = false,
  ): string {
    const params = new URLSearchParams({ target });
    if (download) params.set("download", "1");
    return `${integrationHubUrl(baseUrl, mcpSlug)}?${params.toString()}`;
  },

  async getGeminiConfiguration(
    baseUrl: string,
    mcpSlug: string,
  ): Promise<GeminiMcpConfiguration> {
    const response = await fetch(
      this.artifactUrl(baseUrl, mcpSlug, "gemini"),
      {
        method: "GET",
        credentials: "omit",
        headers: { Accept: "application/json" },
      },
    );

    if (!response.ok) {
      throw new Error(
        `Could not load the Gemini configuration (${response.status}).`,
      );
    }

    const body = (await response.json()) as Partial<GeminiMcpConfiguration>;
    if (!body.mcpServers || typeof body.mcpServers !== "object") {
      throw new Error("The Gemini configuration response is invalid.");
    }
    return body as GeminiMcpConfiguration;
  },
};
