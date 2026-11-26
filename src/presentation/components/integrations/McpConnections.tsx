import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BoxIcon as Box, CheckIcon as Check, ChevronDownIcon as ChevronDown, ClipboardIcon as Copy, DownloadIcon as Download, ExternalLinkIcon as ExternalLink, FileArchiveIcon as FileArchive } from "../../../assets/icons";
import { integrationApiAdapter, type OpenAiPluginInput } from "../../../adapters/api/integrationApiAdapter";
import { env } from "../../../infrastructure/config/env";
import { useCompanySnapshot } from "../../../hooks/useCompanySnapshot";
import { companyMcpUrl } from "../../../domain/company/companySnapshot";
import { useAuthStore } from "../../../infrastructure/store/authStore";
import { CompanyDataState } from "../company/CompanyDataState";
import { WorkspaceDialog } from "../company/WorkspaceDialog";
import { FieldHelp } from "../common/FieldHelp";
import { OPENAI_FIELD_HELP } from "./openAiFieldHelp";
import ui from "../../../styles/workspace.module.css";
import styles from "../../../styles/mcpConnections.module.css";

import type { McpClient as Client } from "../../../types/mcpConnections.types";
import type { ExportFieldProps } from "../../../interfaces/mcp/mcpConnections.interface";

const clients: Record<Client, { name: string; detail: string; source: string }> = {
  claude: { name: "Claude", detail: "Add a custom connector in Claude settings and paste your MCP URL. Follow the connection's sign-in flow if requested.", source: "https://claude.com/docs/connectors/custom/add-unlisted" },
  cursor: { name: "Cursor", detail: "Merge this configuration into .cursor/mcp.json in your project, or ~/.cursor/mcp.json for all projects.", source: "https://cursor.com/docs/mcp" },
  "claude-code": { name: "Claude Code", detail: "Run this command to add the remote server. Use claude mcp login with your server name when sign-in is required.", source: "https://code.claude.com/docs/en/mcp" },
  gemini: { name: "Gemini", detail: "Merge this entry into your Gemini CLI settings.json. Use /mcp auth if the server requires OAuth.", source: "https://geminicli.com/docs/tools/mcp-server/" },
};
const saveFile = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a"); link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

function ExportField({ field, label, value, placeholder, onChange, multiline = false }: ExportFieldProps) {
  const id = `openai-export-${field}`;
  return <div className={ui.field}>
    <div className={styles.fieldHeading}><label className={ui.label} htmlFor={id}>{label}</label><FieldHelp label={label}>{OPENAI_FIELD_HELP[field]}</FieldHelp></div>
    {multiline ? <textarea id={id} className={ui.textarea} rows={4} value={value} onChange={(event) => onChange(event.target.value)} /> : <input id={id} className={ui.input} type={field.endsWith("URL") ? "url" : "text"} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />}
  </div>;
}

export function McpConnections() {
  const companyQuery = useCompanySnapshot();
  const company = companyQuery.data;
  const baseUrl = env.isDev ? env.apiBaseUrlLocal : env.apiBaseUrl;
  const [client, setClient] = useState<Client>("claude");
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");
  const [exportOpen, setExportOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [form, setForm] = useState<OpenAiPluginInput>({ version: "0.1.0" });
  const [logoName, setLogoName] = useState("");
  const timer = useRef<number | undefined>(undefined);
  const downloadController = useRef<AbortController | null>(null);
  const preview = useQuery({
    queryKey: ["openai-package-preview", company?._id],
    queryFn: () => integrationApiAdapter.getOpenAiPreview(baseUrl, company!._id),
    enabled: Boolean(company?._id), retry: false, refetchOnWindowFocus: false,
  });
  useEffect(() => () => { window.clearTimeout(timer.current); downloadController.current?.abort(); }, []);
  useEffect(() => {
    downloadController.current?.abort(); setExportOpen(false); setForm({ version: "0.1.0" }); setLogoName(""); setError("");
  }, [company?._id]);
  if (!company) return <CompanyDataState loading={companyQuery.isPending} error={companyQuery.error} onRetry={() => companyQuery.refetch()} />;
  const slug = company.mcpSlug;
  const url = preview.data?.mcpUrl || companyMcpUrl(baseUrl, slug);
  const configuration = !url || !slug ? "" : client === "claude" ? url : client === "claude-code"
    ? `claude mcp add --transport http ${slug} ${url}`
    : JSON.stringify({ mcpServers: { [slug]: client === "gemini" ? { httpUrl: url, timeout: 30000 } : { url } } }, null, 2);
  const copy = async (text: string, key: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); setError(""); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setCopied(""), 1800); }
    catch { setError("Clipboard access was denied. Select the URL or configuration and copy it manually."); }
  };
  const download = async () => {
    if (!company || downloading) return;
    const companyId = company._id;
    const controller = new AbortController(); downloadController.current = controller;
    setDownloading(true); setError("");
    try {
      const payload = Object.fromEntries(Object.entries(form).filter(([, value]) => typeof value !== "string" || value.trim() !== "")) as OpenAiPluginInput;
      const file = await integrationApiAdapter.downloadOpenAiPackage(baseUrl, companyId, payload, controller.signal);
      if (useAuthStore.getState().user?.id === companyId && !controller.signal.aborted) {
        saveFile(file.blob, file.filename); setExportOpen(false);
      }
    } catch (err) { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not generate the plugin ZIP."); }
    finally { setDownloading(false); }
  };
  const readLogo = (file?: File) => {
    if (!file) { setForm((value) => ({ ...value, logoPng: undefined })); setLogoName(""); return; }
    if (file.type !== "image/png" || file.size > 1024 * 1024) { setError("Choose a square PNG up to 1 MiB. The server validates image dimensions before export."); return; }
    const reader = new FileReader();
    reader.onload = () => { setForm((value) => ({ ...value, logoPng: String(reader.result) })); setLogoName(file.name); setError(""); };
    reader.onerror = () => setError("Could not read this image."); reader.readAsDataURL(file);
  };

  return <div className={ui.page}>
    <div className={ui.pageHeader}><div><h1 className={ui.title}>MCP & Integrations</h1><p className={ui.description}>Connect your tools to a client, or prepare a package for the OpenAI directory.</p></div></div>
    <section className={styles.endpoint}><label className={ui.label} htmlFor="company-mcp-url">Universal MCP URL</label><div className={styles.urlRow}><input id="company-mcp-url" className={`${ui.input} ${ui.mono}`} value={url || "No MCP URL is recorded for this company"} readOnly /><button type="button" className={ui.button} disabled={!url} onClick={() => copy(url!, "url")}>{copied === "url" ? <Check size={15} /> : <Copy size={15} />}{copied === "url" ? "Copied" : "Copy URL"}</button></div><p className={ui.help}>Streamable HTTP endpoint. Connection and authentication depend on your server configuration.</p></section>
    {error && !exportOpen && <p role="alert" className={ui.error}>{error}</p>}
    <section className={styles.connection} aria-labelledby="direct-connection-title"><div className={styles.sectionIntro}><div><h2 id="direct-connection-title" className={ui.panelTitle}>Connect a client</h2><p className={ui.description}>Direct connection is separate from directory publishing.</p></div><div className={styles.clientSelect}><select value={client} aria-label="MCP client" onChange={(event) => { setClient(event.target.value as Client); setCopied(""); }} className={ui.select}>{Object.entries(clients).map(([key, item]) => <option key={key} value={key}>{item.name}</option>)}</select><ChevronDown size={15} aria-hidden="true" /></div></div><p className={styles.instructions}>{clients[client].detail}</p><pre className={styles.configuration}><code>{configuration || "The registered MCP URL is unavailable."}</code></pre><div className={styles.configurationActions}><div className={ui.actions}><button type="button" className={ui.button} disabled={!url} onClick={() => copy(configuration, "config")}><Copy size={14} />{copied === "config" ? "Copied" : client === "claude-code" ? "Copy command" : client === "claude" ? "Copy URL" : "Copy configuration"}</button>{(client === "cursor" || client === "gemini") && <button type="button" className={ui.button} disabled={!url} onClick={() => saveFile(new Blob([configuration], { type: "application/json" }), `${slug}-${client}-settings.json`)}><Download size={14} />Download JSON</button>}</div><a className={styles.sourceLink} href={clients[client].source} target="_blank" rel="noreferrer">Client documentation <ExternalLink size={13} /></a></div></section>
    <section className={styles.exportRow}><span className={styles.exportIcon}><FileArchive size={22} /></span><div><h2 className={ui.panelTitle}>OpenAI plugin package</h2><p className={ui.description}>Download a draft ZIP for your developers. No credentials or backend source are included.</p></div><button type="button" className={ui.primary} disabled={!url} onClick={() => { setError(""); setExportOpen(true); }}><Download size={15} />OpenAI ZIP</button></section>
    {exportOpen && <WorkspaceDialog title="Prepare an OpenAI plugin" description="Optional listing details travel with the draft. Downloading does not publish your plugin or verify its OAuth flow." onClose={() => { if (!downloading) setExportOpen(false); }} footer={<><button type="button" className={ui.button} onClick={() => setExportOpen(false)} disabled={downloading}>Cancel</button><button type="button" className={ui.primary} onClick={download} disabled={downloading || preview.isPending || preview.isError}><Download size={15} />{downloading ? "Preparing ZIP…" : "Download draft ZIP"}</button></>}>
      <div className={ui.form}>
        <p className={ui.notice}>{preview.isPending ? "Loading package configuration…" : preview.isError ? "Package configuration is unavailable. Retry before downloading." : preview.data?.authStatus.status === "deployment_configured" ? "MCP OAuth settings are configured for export. The runtime connection and directory review are not verified." : "MCP OAuth configuration is unresolved. This ZIP remains a draft and does not promise authenticated installation."}</p>
        {preview.isError && <button className={ui.button} type="button" onClick={() => preview.refetch()}>Retry package configuration</button>}
        <section className={styles.formSection} aria-labelledby="package-identity-title"><div className={styles.fieldHeading}><h3 id="package-identity-title">Package identity</h3><FieldHelp label="Package identity">These values identify the downloadable release. They do not change your company account, MCP URL or subscription.</FieldHelp></div>
          <div className={ui.gridTwo}><ExportField field="name" label="Package name" value={form.name || ""} placeholder={preview.data?.packageName || slug || ""} onChange={(value) => setForm({ ...form, name: value })} /><ExportField field="version" label="Version" value={form.version || ""} onChange={(value) => setForm({ ...form, version: value })} /></div>
        </section>
        <section className={styles.formSection} aria-labelledby="public-listing-title"><div className={styles.fieldHeading}><h3 id="public-listing-title">Public listing</h3><FieldHelp label="Public listing">Company-approved information for the OpenAI listing. You can leave incomplete details out of a draft; required omissions appear in its validation report.</FieldHelp></div>
          <div className={ui.gridTwo}><ExportField field="displayName" label="Display name" value={form.displayName || ""} placeholder={company.companyName} onChange={(value) => setForm({ ...form, displayName: value })} /><ExportField field="developerName" label="Developer name" value={form.developerName || ""} placeholder={company.companyName} onChange={(value) => setForm({ ...form, developerName: value })} /></div>
          <ExportField field="shortDescription" label="Short description" value={form.shortDescription || ""} onChange={(value) => setForm({ ...form, shortDescription: value })} />
          <ExportField field="longDescription" label="Description" multiline value={form.longDescription || ""} onChange={(value) => setForm({ ...form, longDescription: value })} />
        </section>
        <section className={styles.formSection} aria-labelledby="listing-links-title"><div className={styles.fieldHeading}><h3 id="listing-links-title">Website & legal links</h3><FieldHelp label="Website and legal links">Use your company's real public HTTPS pages. Do not enter internal API URLs, localhost addresses or secret-bearing links.</FieldHelp></div><div className={ui.gridTwo}>{([["websiteURL", "Website"], ["supportURL", "Support URL"], ["privacyPolicyURL", "Privacy policy URL"], ["termsOfServiceURL", "Terms URL"]] as const).map(([key, label]) => <ExportField key={key} field={key} label={label} value={form[key] || ""} placeholder="https://" onChange={(value) => setForm({ ...form, [key]: value })} />)}</div></section>
        <div className={ui.field}><div className={styles.fieldHeading}><label htmlFor="openai-logo-png" className={ui.label}>Logo PNG (optional)</label><FieldHelp label="Logo PNG">{OPENAI_FIELD_HELP.logoPng}</FieldHelp></div><input id="openai-logo-png" type="file" accept="image/png" className={styles.fileInput} onChange={(event) => readLogo(event.target.files?.[0])} /><span className={ui.help}>{logoName || "Square PNG, 48–1,024 px, up to 1 MiB. Used for the logo and composer icon."}</span></div>
        <div className={styles.packageContents}><Box size={16} /><p>Includes plugin.json, mcp.json and a draft validation report. Missing listing or authentication details are reported, not invented.</p></div>
        {error && <p role="alert" className={ui.error}>{error}</p>}
      </div>
    </WorkspaceDialog>}
  </div>;
}
