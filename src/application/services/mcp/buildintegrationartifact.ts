export const SUPPORTED_INTEGRATION_ARTIFACT_TARGETS = [
  "manifest",
  "gemini",
] as const;

export type IntegrationArtifactTarget =
  (typeof SUPPORTED_INTEGRATION_ARTIFACT_TARGETS)[number];

export interface PublicIntegrationApi {
  name?: unknown;
  mcpToolName?: unknown;
  mcpDescription?: unknown;
  method?: unknown;
  endpoint?: unknown;
}

export interface PublicIntegrationCompany {
  companyName?: unknown;
  mcpSlug?: unknown;
  apis?: PublicIntegrationApi[];
}

export interface BuiltIntegrationArtifact {
  target: IntegrationArtifactTarget;
  filename: string;
  body: Record<string, unknown>;
}

export class UnsupportedIntegrationArtifactTargetError extends Error {
  readonly target: string;

  constructor(target: unknown) {
    const printableTarget = Array.isArray(target)
      ? target.map(String).join(",")
      : String(target ?? "");
    super(`Unsupported integration artifact target "${printableTarget}"`);
    this.name = "UnsupportedIntegrationArtifactTargetError";
    this.target = printableTarget;
  }
}

const cleanText = (value: unknown, maxLength: number): string =>
  String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);

export const normalizeIntegrationArtifactTarget = (
  value: unknown,
): IntegrationArtifactTarget | null => {
  if (value === undefined || value === null) return "manifest";
  if (typeof value !== "string") return null;

  const target = value.trim().toLowerCase();
  if (!target || target === "manifest" || target === "mcp") {
    return "manifest";
  }
  if (target === "gemini") return "gemini";
  return null;
};

/**
 * Mirrors the tool-name normalization used by registerCompanyApiTools. Stored
 * mcpToolName wins; an API name is only a fallback. The caller handles
 * duplicate suffixes in the same registration order as the MCP server.
 */
export const sanitizeRegisteredToolName = (
  value: unknown,
  index: number,
): string => {
  const normalized = String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return normalized || `api_${index + 1}`;
};

/**
 * Public artifacts describe an upstream route, never its configured query or
 * fragment. This also reduces an absolute endpoint URL to its pathname.
 */
export const sanitizePublicEndpointPath = (value: unknown): string => {
  const raw = String(value ?? "").trim();
  if (!raw) return "/";

  let path = raw.split(/[?#]/, 1)[0];
  try {
    const parsed = new URL(raw);
    path = parsed.pathname;
  } catch {
    // Relative API paths are expected and are handled by the split above.
  }

  const cleanPath = path
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
  if (!cleanPath) return "/";
  return cleanPath.startsWith("/") ? cleanPath : `/${cleanPath}`;
};

const safeMethod = (value: unknown): string => {
  const method = String(value ?? "GET").trim().toUpperCase();
  return /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(method)
    ? method
    : "GET";
};

export const buildPublicToolInventory = (
  company: PublicIntegrationCompany,
): Array<Record<string, string>> => {
  const apis = Array.isArray(company.apis) ? company.apis : [];
  const usedNames = new Set<string>();

  return apis.map((api, index) => {
    const preferredName = api.mcpToolName || api.name || `api_${index + 1}`;
    const baseName = sanitizeRegisteredToolName(preferredName, index);
    let toolName = baseName;
    let suffix = 2;
    while (usedNames.has(toolName)) {
      toolName = `${baseName}_${suffix}`;
      suffix += 1;
    }
    usedNames.add(toolName);

    return {
      name: toolName,
      title: cleanText(api.name, 120) || toolName,
      description: cleanText(api.mcpDescription, 300),
      method: safeMethod(api.method),
      endpoint: sanitizePublicEndpointPath(api.endpoint),
    };
  });
};

const cleanBaseUrl = (baseUrl: string): string =>
  String(baseUrl || "").trim().replace(/\/+$/, "");

const cleanSlug = (company: PublicIntegrationCompany): string =>
  String(company.mcpSlug || "")
    .trim()
    .toLowerCase();

const geminiServerKey = (company: PublicIntegrationCompany): string =>
  (cleanSlug(company) || cleanText(company.companyName, 120).toLowerCase())
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-") || "server";

const buildGeminiConfiguration = (
  company: PublicIntegrationCompany,
  mcpUrl: string,
): Record<string, unknown> => ({
  mcpServers: {
    [geminiServerKey(company)]: {
      httpUrl: mcpUrl,
      timeout: 30000,
    },
  },
});

export const buildIntegrationArtifact = (
  company: PublicIntegrationCompany,
  baseUrl: string,
  requestedTarget: unknown = "manifest",
  generatedAt: Date = new Date(),
): BuiltIntegrationArtifact => {
  const target = normalizeIntegrationArtifactTarget(requestedTarget);
  if (!target) {
    throw new UnsupportedIntegrationArtifactTargetError(requestedTarget);
  }

  const slug = cleanSlug(company);
  const encodedSlug = encodeURIComponent(slug);
  const publicBaseUrl = cleanBaseUrl(baseUrl);
  const mcpUrl = `${publicBaseUrl}/mcp/${encodedSlug}`;
  const hubUrl = `${publicBaseUrl}/api/integration/${encodedSlug}`;

  if (target === "gemini") {
    return {
      target,
      filename: `${slug}-gemini-settings.json`,
      body: buildGeminiConfiguration(company, mcpUrl),
    };
  }

  const companyName = cleanText(company.companyName, 160) || slug;
  return {
    target,
    filename: `${slug}-integration-manifest.json`,
    body: {
      schema: "softtech-ai/mcp-integration-manifest@2",
      company: companyName,
      generatedAt: generatedAt.toISOString(),
      server: {
        name: `${companyName} MCP Server`,
        url: mcpUrl,
        transport: "streamable-http",
        protocolVersion: "2024-11-05",
      },
      tools: buildPublicToolInventory(company),
      artifacts: {
        gemini: {
          copyConfigurationUrl: `${hubUrl}?target=gemini`,
          downloadConfigurationUrl: `${hubUrl}?target=gemini&download=1`,
          explanation:
            "Merge the returned mcpServers object into Gemini CLI settings. Downloading the file does not install it.",
        },
      },
      connectorSetup: {
        claude: [
          "Open Claude Settings, then Connectors.",
          "Choose Add custom connector.",
          `Paste the MCP server URL and save: ${mcpUrl}`,
        ],
        chatgpt: [
          "Open ChatGPT Settings, then Apps & Connectors and Advanced settings.",
          "Enable Developer mode and choose Create.",
          `Paste the MCP server URL and save: ${mcpUrl}`,
        ],
        cursor: [
          "Open Cursor Settings, then Tools & MCP.",
          "Choose New MCP Server and select Streamable HTTP.",
          `Paste the MCP server URL and connect: ${mcpUrl}`,
        ],
        inspector: [
          "Run npx @modelcontextprotocol/inspector.",
          "Select Streamable HTTP.",
          `Paste the MCP server URL and choose Connect: ${mcpUrl}`,
        ],
      },
      security:
        "This artifact contains no upstream credentials. A client may still request sign-in when the registered MCP tools require user authorization.",
    },
  };
};
