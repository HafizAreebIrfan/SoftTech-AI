import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CheckIcon as Check,
  ChevronDownIcon as ChevronDown,
  ClipboardIcon as Copy,
  DownloadIcon as Download,
  ExternalLinkIcon as ExternalLink,
} from "../../../assets/icons";
import {
  integrationApiAdapter,
  type OpenAiPluginInput,
} from "../../../adapters/api/integrationApiAdapter";
import { env } from "../../../infrastructure/config/env";
import { useCompanySnapshot } from "../../../hooks/useCompanySnapshot";
import {
  companyMcpUrl,
  type CompanySnapshot,
} from "../../../domain/company/companySnapshot";
import { useAuthStore } from "../../../infrastructure/store/authStore";
import { CompanyDataState } from "../company/CompanyDataState";
import { OpenAiPackagePanel } from "./OpenAiPackagePanel";
import { suggestListingDescriptions } from "./openAiPackageForm";
import type { McpClient as Client } from "../../../types/mcpConnections.types";
import ui from "../../../styles/workspace.module.css";
import styles from "../../../styles/mcpConnections.module.css";

const clients: Record<
  Client,
  { name: string; detail: string; source: string }
> = {
  chatgpt: {
    name: "ChatGPT",
    detail:
      "Add a custom connector in Chatgpt plugin settings and paste your MCP URL. Follow the connection's sign-in flow if requested.",
    source: "https://developers.openai.com/plugins/deploy/connect-chatgpt",
  },
  claude: {
    name: "Claude",
    detail:
      "Add a custom connector in Claude settings and paste your MCP URL. Follow the connection's sign-in flow if requested.",
    source: "https://claude.com/docs/connectors/custom/add-unlisted",
  },
  cursor: {
    name: "Cursor",
    detail:
      "Merge this configuration into .cursor/mcp.json in your project, or ~/.cursor/mcp.json for all projects.",
    source: "https://cursor.com/docs/mcp",
  },
  "claude-code": {
    name: "Claude Code",
    detail:
      "Run this command to add the remote server. Use claude mcp login with your server name when sign-in is required.",
    source: "https://code.claude.com/docs/en/mcp",
  },
  gemini: {
    name: "Gemini",
    detail:
      "Merge this entry into your Gemini CLI settings.json. Use /mcp auth if the server requires OAuth.",
    source: "https://geminicli.com/docs/tools/mcp-server/",
  },
};
const saveFile = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

function CompanyConnections({ company }: { company: CompanySnapshot }) {
  const baseUrl = env.isDev ? env.apiBaseUrlLocal : env.apiBaseUrl;
  const [client, setClient] = useState<Client>("chatgpt");
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");
  const timer = useRef<number | undefined>(undefined);
  const preview = useQuery({
    queryKey: ["openai-package-preview", company._id],
    queryFn: () => integrationApiAdapter.getOpenAiPreview(baseUrl, company._id),
    retry: false,
    refetchOnWindowFocus: false,
  });
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const slug = company.mcpSlug;
  const url = preview.data?.mcpUrl || companyMcpUrl(baseUrl, slug);
  const configuration =
    !url || !slug
      ? ""
      : client === "claude" || client === "chatgpt"
        ? url
        : client === "claude-code"
          ? `claude mcp add --transport http ${slug} ${url}`
          : JSON.stringify(
              {
                mcpServers: {
                  [slug]:
                    client === "gemini"
                      ? { httpUrl: url, timeout: 30000 }
                      : { url },
                },
              },
              null,
              2,
            );
  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setError("");
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(""), 1800);
    } catch {
      setError(
        "Clipboard access was denied. Select the URL or configuration and copy it manually.",
      );
    }
  };
  const download = async (payload: OpenAiPluginInput, signal: AbortSignal) => {
    const companyId = company._id;
    const current = () =>
      !signal.aborted && useAuthStore.getState().user?.id === companyId;
    if (!current()) throw new Error("This workspace is no longer active.");
    const file = await integrationApiAdapter.downloadOpenAiPackage(
      baseUrl,
      companyId,
      payload,
      signal,
    );
    if (!current()) throw new Error("This workspace is no longer active.");
    saveFile(file.blob, file.filename);
    return file.filename;
  };

  return (
    <div className={ui.page}>
      <div className={ui.pageHeader}>
        <div>
          <h1 className={ui.title}>MCP & Integrations</h1>
          <p className={ui.description}>
            Connect your tools to a client, or prepare a package for the OpenAI
            directory.
          </p>
        </div>
      </div>
      <section className={styles.endpoint}>
        <label className={ui.label} htmlFor="company-mcp-url">
          Universal MCP URL
        </label>
        <div className={styles.urlRow}>
          <input
            id="company-mcp-url"
            className={`${ui.input} ${ui.mono}`}
            value={url || "No MCP URL is recorded for this company"}
            readOnly
          />
          <button
            type="button"
            className={ui.button}
            disabled={!url}
            onClick={() => copy(url!, "url")}
          >
            {copied === "url" ? <Check size={15} /> : <Copy size={15} />}
            {copied === "url" ? "Copied" : "Copy URL"}
          </button>
        </div>
        <p className={ui.help}>
          Streamable HTTP endpoint. Connection and authentication depend on your
          server configuration.
        </p>
      </section>
      {error && (
        <p role="alert" className={ui.error}>
          {error}
        </p>
      )}
      <section
        className={styles.connection}
        aria-labelledby="direct-connection-title"
      >
        <div className={styles.sectionIntro}>
          <div>
            <h2 id="direct-connection-title" className={ui.panelTitle}>
              Connect a client
            </h2>
            <p className={ui.description}>
              Direct connection is separate from directory publishing.
            </p>
          </div>
          <div className={styles.clientSelect}>
            <select
              value={client}
              aria-label="MCP client"
              onChange={(event) => {
                setClient(event.target.value as Client);
                setCopied("");
              }}
              className={ui.select}
            >
              {Object.entries(clients).map(([key, item]) => (
                <option key={key} value={key}>
                  {item.name}
                </option>
              ))}
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </div>
        </div>
        <p className={styles.instructions}>{clients[client].detail}</p>
        <pre className={styles.configuration}>
          <code>
            {configuration || "The registered MCP URL is unavailable."}
          </code>
        </pre>
        <div className={styles.configurationActions}>
          <div className={ui.actions}>
            <button
              type="button"
              className={ui.button}
              disabled={!configuration}
              onClick={() => copy(configuration, "config")}
            >
              <Copy size={14} />
              {copied === "config"
                ? "Copied"
                : client === "claude-code"
                  ? "Copy command"
                  : client === "claude" || client === "chatgpt"
                    ? "Copy URL"
                    : "Copy configuration"}
            </button>
            {(client === "cursor" || client === "gemini") && (
              <button
                type="button"
                className={ui.button}
                disabled={!configuration}
                onClick={() =>
                  saveFile(
                    new Blob([configuration], { type: "application/json" }),
                    `${slug}-${client}-settings.json`,
                  )
                }
              >
                <Download size={14} />
                Download JSON
              </button>
            )}
          </div>
          <a
            className={styles.sourceLink}
            href={clients[client].source}
            target="_blank"
            rel="noreferrer"
          >
            Client documentation <ExternalLink size={13} />
          </a>
        </div>
      </section>
      {client === "chatgpt" && (
        <OpenAiPackagePanel
          companyId={company._id}
          companyName={company.companyName}
          listingSuggestions={suggestListingDescriptions(company.apis)}
          preview={preview.data}
          previewStatus={preview.status}
          onRetry={() => preview.refetch()}
          onDownload={download}
        />
      )}
    </div>
  );
}

export function McpConnections() {
  const query = useCompanySnapshot();
  return query.data ? (
    <CompanyConnections key={query.data._id} company={query.data} />
  ) : (
    <CompanyDataState
      loading={query.isPending}
      error={query.error}
      onRetry={() => query.refetch()}
    />
  );
}
