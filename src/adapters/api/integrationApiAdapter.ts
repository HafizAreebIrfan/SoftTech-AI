import { get, postDownload } from "./httpClient";

export interface OpenAiPluginInput {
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
  defaultPrompt?: string[];
  logoPng?: string;
}

export interface OpenAiPackagePreview {
  mcpUrl: string;
  packageName: string;
  requirements: {
    draft: true;
    uploadLimits: Record<string, number>;
    finalLimits: Record<string, number>;
    sources: unknown;
    [key: string]: unknown;
  };
  authStatus: {
    status: "unresolved" | "deployment_configured";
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
    if (!response?.success || !response.data?.mcpUrl || !response.data?.authStatus) {
      throw new Error("Could not load OpenAI package information.");
    }
    return response.data;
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
