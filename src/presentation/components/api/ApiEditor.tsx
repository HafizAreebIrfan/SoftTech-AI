import { useId, useMemo, useRef, useState } from "react";
import { FileJsonIcon, SaveIcon as Save } from "../../../assets/icons";
import { MAX_SAMPLE_RESPONSE_SIZE, readSampleResponse, serializeSampleResponse } from "../../../domain/company/apiManagementEditor";
import { draftEditorDescription, prepareEditorEndpoint } from "../../../domain/company/apiEditorEndpoint";
import type { ApiEditorProps } from "../../../interfaces/common/apiEditor.interface";
import type { ApiBodyMode } from "../../../types/apiBody.types";
import { parseApiFields, type ApiFieldRow } from "../../../utils/mcp/apiFieldRows";
import { ApiFieldsEditor } from "./ApiFieldsEditor";
import { useErrorStore } from "../../../infrastructure/store/errorStore";
import { WorkspaceDialog } from "../company/WorkspaceDialog";
import { OAuthCallbackGuide } from "../common/OAuthCallbackGuide";
import ui from "../../../styles/workspace.module.css";
import styles from "../../../styles/apiEditor.module.css";

const authOptions = ["No Auth", "API Key", "Bearer Token", "Basic Auth", "OAuth 2.0", "User OAuth"];
const normalizeAuth = (value: unknown) => {
  const key = String(value || "").toLowerCase().replace(/[\s_-]/g, "");
  if (["none", "noauth", ""].includes(key)) return "No Auth";
  if (key === "apikey") return "API Key";
  if (key === "bearer" || key === "bearertoken") return "Bearer Token";
  if (key === "basic" || key === "basicauth") return "Basic Auth";
  if (key === "oauthuser" || key === "useroauth") return "User OAuth";
  if (key.startsWith("oauth")) return "OAuth 2.0";
  return String(value);
};
const rowsOf = (value: unknown, dynamic: boolean) => {
  try { return { rows: parseApiFields(value, dynamic), error: "" }; }
  catch { return { rows: [], error: "One saved field group could not be parsed. It will be retained unless you explicitly edit that group." }; }
};

export function ApiEditor({ api, companyName, initialDescription, initialSection, onClose, onSave, onAnalyzeSample, saving, error }: ApiEditorProps) {
  const isServerOffline = useErrorStore((state) => state.isServerOffline);
  const original = useMemo(() => ({ name: String(api?.name || ""), endpoint: `${api?.baseUrl || ""}${api?.endpoint || ""}`, method: String(api?.method || "GET"), auth: normalizeAuth(api?.authType), authHeader: String(api?.authHeader || "x-api-key"), clientId: String(api?.oauth?.clientId || ""), tokenUrl: String(api?.oauth?.tokenUrl || ""), authorizationUrl: String(api?.oauth?.authorizationUrl || ""), scopes: (api?.oauth?.scopes || []).join(" "), description: String(api?.mcpDescription || ""), partialUpdates: (api?.uiConfig?.inlineEdit as { partialUpdates?: boolean } | undefined)?.partialUpdates === true, admin: api?.audience === "admin", checkout: typeof api?.isCheckout === "boolean" ? api.isCheckout : api?.isCheckoutApi === true, realtime: api?.isRealtimeApi === true, checkoutUrl: String(api?.webCheckoutUrl || ""), mobileLink: String(api?.mobileDeepLinkUrl || api?.mobileDeepLink || ""), streamUrl: String(api?.streamUrl || "") }), [api]);
  const [form, setForm] = useState(() => ({ ...original, description: initialDescription ?? original.description }));
  const initialFields = useMemo(() => ({ params: rowsOf(api?.params, true), headers: rowsOf(api?.headers, false), body: rowsOf(api?.body, true) }), [api]);
  const [fields, setFields] = useState<Record<"params" | "headers" | "body", ApiFieldRow[]>>({ params: initialFields.params.rows, headers: initialFields.headers.rows, body: initialFields.body.rows });
  const [dirtyFields, setDirtyFields] = useState<string[]>([]);
  const [pendingJson, setPendingJson] = useState<Record<string, boolean>>({});
  const [secret, setSecret] = useState("");
  const [basicUsername, setBasicUsername] = useState("");
  const [clearCredentials, setClearCredentials] = useState(false);
  const [localError, setLocalError] = useState("");
  const [tab, setTab] = useState(initialSection ?? (initialDescription === undefined ? "request" : "description"));
  const [discard, setDiscard] = useState(false);
  const initialBodyMode = api?.bodyMode || "json";
  const [bodyMode, setBodyMode] = useState<ApiBodyMode>(initialBodyMode);
  const originalSample = useMemo(() => readSampleResponse(api), [api]);
  const [sample, setSample] = useState(originalSample);
  const [sampleError, setSampleError] = useState("");
  const sampleHelpId = useId();
  const sampleLoad = useRef(0);
  const [readingSample, setReadingSample] = useState(false);
  const hasFormEdits = bodyMode !== initialBodyMode || JSON.stringify(form) !== JSON.stringify(original) || dirtyFields.length > 0 || secret !== "" || basicUsername !== "" || clearCredentials;
  const requestChanged = !api || hasFormEdits;
  const sampleChanged = sample !== originalSample;
  const pendingFields = Object.values(pendingJson).some(Boolean);
  const [endpointNotice, setEndpointNotice] = useState("");
  const [endpointError, setEndpointError] = useState("");
  const endpointHintId = useId();
  const hasUnsavedEdits = hasFormEdits || sampleChanged || pendingFields;
  const changed = requestChanged || sampleChanged || pendingFields;
  const close = () => { if (saving) return; if (hasUnsavedEdits || readingSample) setDiscard(true); else onClose(); };
  const edit = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const editEndpoint = (value: string) => { edit("endpoint", value); setEndpointNotice(""); setEndpointError(""); };
  const prepareEndpoint = (value: string) => {
    const prepared = prepareEditorEndpoint(value, fields.params, form.auth === "API Key" ? form.authHeader : undefined);
    if (prepared.rows.length > 150) throw new Error("An API can have at most 150 parameters.");
    if (prepared.added && initialFields.params.error && !dirtyFields.includes("params")) {
      throw new Error("The saved parameter group could not be read. Review it in Request before importing URL parameters.");
    }
    return prepared;
  };
  const commitEndpoint = (value: string) => {
    if (saving || (value === original.endpoint && api) || !value.trim()) return;
    if (pendingJson.params) { setEndpointError("Apply the open Parameters JSON editor before importing URL parameters."); return; }
    try {
      const next = prepareEndpoint(value);
      setEndpointError("");
      edit("endpoint", next.href);
      if (next.added) {
        setFields((current) => ({ ...current, params: next.rows }));
        setDirtyFields((current) => current.includes("params") ? current : [...current, "params"]);
      }
      const notes = [
        next.added ? `Added ${next.added} ${next.added === 1 ? "parameter" : "parameters"} to Request.` : "",
        next.reused ? "Existing parameter values were kept." : "",
        next.retained ? "Repeated or path-matching query keys stay in the URL." : "",
      ].filter(Boolean).join(" ");
      if (notes) setEndpointNotice(notes);
    } catch (cause) {
      edit("endpoint", value);
      setEndpointNotice("");
      setEndpointError(cause instanceof Error ? cause.message : "Could not read the endpoint URL.");
    }
  };
  const editSample = (value: string) => {
    sampleLoad.current++;
    setReadingSample(false);
    setSample(value);
    setSampleError("");
  };
  const loadSample = async (file: File) => {
    const request = ++sampleLoad.current;
    setSampleError("");
    setReadingSample(false);
    if (file.size > MAX_SAMPLE_RESPONSE_SIZE) { setSampleError("Sample JSON must be 250 KB or smaller."); return; }
    setReadingSample(true);
    try {
      const text = await file.text();
      serializeSampleResponse(text);
      if (sampleLoad.current === request) setSample(text);
    } catch (cause) {
      if (sampleLoad.current === request) setSampleError(cause instanceof Error ? cause.message : "Could not read the sample file.");
    } finally {
      if (sampleLoad.current === request) setReadingSample(false);
    }
  };
  const sampleJson = () => {
    try { return serializeSampleResponse(sample); }
    catch (cause) {
      setSampleError(cause instanceof Error ? cause.message : "Enter valid sample JSON.");
      setTab("sample");
    }
  };
  const save = (openTest = false) => {
    setLocalError("");
    if (saving || readingSample) return;
    if (pendingFields) { setLocalError("Apply the open JSON editor before saving."); setTab("request"); return; }
    const changes: Record<string, unknown> = {};
    const sampleValue = sampleChanged && sample.trim() ? sampleJson() : undefined;
    if (sampleChanged && sample.trim() && sampleValue === undefined) return;
    if (sampleChanged && (api || sampleValue !== undefined)) changes.sampleResponse = sampleValue ?? null;
    if (api && !requestChanged) { onSave(changes, openTest); return; }
    if (!form.name.trim()) { setLocalError("Enter an API name."); return; }
    const endpointChanged = !api || form.endpoint !== original.endpoint;
    let endpoint: ReturnType<typeof prepareEditorEndpoint> | undefined;
    if (endpointChanged) {
      try { endpoint = prepareEndpoint(form.endpoint); setEndpointError(""); }
      catch (cause) { setEndpointError(cause instanceof Error ? cause.message : "Enter a valid endpoint URL."); return; }
    }
    if (api && endpoint && configured && !clearCredentials) {
      try {
        if (endpoint.baseUrl !== new URL(original.endpoint).origin) { setLocalError("Remove the stored credentials explicitly before changing the API host, then supply credentials for the new host."); return; }
      } catch { setLocalError("Remove the stored credentials explicitly before replacing an invalid saved API URL."); return; }
    }
    if (bodyMode === "multipart" && !["POST", "PUT", "PATCH"].includes(form.method)) { setLocalError("Form data requires POST, PUT or PATCH."); return; }
    if (bodyMode !== initialBodyMode || !api && bodyMode === "multipart") changes.bodyMode = bodyMode;
    if (!api || form.name !== original.name) changes.name = form.name;
    if (!api || form.method !== original.method) changes.method = form.method;
    if (endpoint) { changes.baseUrl = endpoint.baseUrl; changes.endpoint = endpoint.endpoint; }
    if (!api || form.description !== original.description) {
      changes.mcpDescription = !api && !form.description.trim() ? draftEditorDescription({
        name: form.name, method: form.method, endpoint: endpoint?.endpoint ?? form.endpoint, companyName,
        params: endpoint?.rows ?? fields.params, body: fields.body, isMultipart: bodyMode === "multipart",
      }) : form.description;
    }
    if (!api || form.auth !== original.auth) { changes.authType = form.auth; changes.requiresAuth = form.auth === "User OAuth"; }
    if (form.auth === "API Key" && (!api || form.authHeader !== original.authHeader)) changes.authHeader = form.authHeader;
    if (secret) {
      if (form.auth === "API Key") changes.apiKey = secret;
      if (form.auth === "Bearer Token") changes.bearerToken = secret;
    }
    if (clearCredentials) changes.clearCredentials = true;
    if (form.auth.includes("OAuth") && (!api || form.auth !== original.auth || secret || ["clientId", "tokenUrl", "authorizationUrl", "scopes"].some((key) => form[key as keyof typeof form] !== original[key as keyof typeof form]))) {
      changes.oauth = { clientId: form.clientId, tokenUrl: form.tokenUrl, authorizationUrl: form.authorizationUrl, scopes: form.scopes.split(/\s+/).filter(Boolean), flow: form.auth === "User OAuth" ? "authorization_code" : "client_credentials", ...(secret ? { clientSecret: secret } : {}) };
    }
    if (!api || form.admin !== original.admin) changes.audience = form.admin ? "admin" : "customer";
    if (!api || form.checkout !== original.checkout) changes.isCheckout = form.checkout;
    if (!api || form.realtime !== original.realtime) changes.isRealtimeApi = form.realtime;
    for (const [field, key] of [["checkoutUrl", "webCheckoutUrl"], ["mobileLink", "mobileDeepLinkUrl"], ["streamUrl", "streamUrl"]] as const) if (!api || form[field] !== original[field]) changes[key] = form[field];
    if (form.realtime && !form.streamUrl.trim()) { setLocalError("Enter the WebSocket or event-stream URL."); return; }
    if (form.partialUpdates !== original.partialUpdates) changes.uiConfig = { ...api?.uiConfig, inlineEdit: { partialUpdates: form.partialUpdates } };
    for (const key of ["params", "headers", "body"] as const) {
      if (!api || dirtyFields.includes(key) || key === "body" && bodyMode !== initialBodyMode || key === "params" && endpoint?.added) {
        changes[key] = (key === "params" ? endpoint?.rows ?? fields.params : fields[key]).filter((row) => row.key.trim());
      }
    }
    if (form.auth === "Basic Auth" && (basicUsername || secret)) {
      if (!basicUsername || !secret) { setLocalError("Enter both the Basic username and password or API token."); return; }
      try { changes.headers = [...fields.headers.filter((row) => !/^authorization$/i.test(row.key)), { key: "Authorization", value: `Basic ${btoa(`${basicUsername}:${secret}`)}`, isDynamic: false }]; }
      catch { setLocalError("Basic credentials contain unsupported characters."); return; }
    }
    onSave(changes, openTest);
  };
  const analyzeSample = () => {
    if (requestChanged || pendingFields || saving || readingSample) return;
    const value = sampleJson();
    if (value !== undefined) onAnalyzeSample?.(value);
  };
  const configured = api?.hasApiKey || api?.hasBearerToken || api?.hasOAuthSecret || api?.hasBasicCredentials || Boolean(api?.oauth?.hasOAuthSecret) || initialFields.headers.rows.some((row) => Boolean(row.hasApiKey || row.hasBearerToken || row.hasOAuthSecret));
  return <WorkspaceDialog title={api ? `Edit ${api.name || "API"}` : "Add an API"} description="Changes stay in this editor until saved. Stored credentials are not returned to your browser." onClose={close} footer={<>
    <button type="button" className={ui.button} disabled={saving} onClick={close}>Cancel</button>
    <button type="button" className={ui.button} disabled={saving || isServerOffline || readingSample} onClick={() => save(true)}>{changed ? "Save & open test" : "Test API"}</button>
    <button type="button" className={ui.primary} onClick={() => save()} disabled={saving || isServerOffline || readingSample || !hasUnsavedEdits}><Save size={15} />{saving ? "Saving…" : api ? "Save API" : "Add API"}</button>
  </>}>
    <div className={ui.form}>
      {discard && <div className={ui.notice}><p>Discard the unsaved changes in this editor?</p><div className={ui.actions}><button type="button" className={ui.danger} onClick={onClose}>Discard changes</button><button type="button" className={ui.button} onClick={() => setDiscard(false)}>Keep editing</button></div></div>}
      <label className={ui.field}><span className={ui.label}>API name</span><input autoFocus className={ui.input} value={form.name} onChange={(event) => edit("name", event.target.value)} placeholder="e.g. Search records" /></label>
      <div className={styles.endpointFields}>
        <label className={ui.field}><span className={ui.label}>Method</span><select className={ui.select} value={form.method} onChange={(event) => edit("method", event.target.value)}>{["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].map((method) => <option key={method}>{method}</option>)}</select></label>
        <div className={ui.field}>
          <label htmlFor={`${endpointHintId}-input`} className={ui.label}><span>Endpoint URL</span></label>
          <input id={`${endpointHintId}-input`} className={ui.input} value={form.endpoint} placeholder="https://api.example.com/records"
            aria-invalid={Boolean(endpointError)} aria-describedby={endpointHintId}
            onChange={(event) => editEndpoint(event.target.value)}
            onBlur={(event) => commitEndpoint(event.currentTarget.value)}
            onPaste={(event) => {
              const pasted = event.clipboardData.getData("text").trim();
              if (!/^https?:\/\//i.test(pasted) || /\r|\n/.test(pasted)) return;
              event.preventDefault();
              if (pendingJson.params) editEndpoint(pasted);
              commitEndpoint(pasted);
            }} />
          {endpointError ? <span id={endpointHintId} role="alert" className={styles.endpointError}>{endpointError}</span> : (
            <span id={endpointHintId} className={ui.help} role={endpointNotice ? "status" : undefined}>{endpointNotice || "Paste a URL to fill in its path and query parameters under Request."}</span>
          )}
        </div>
      </div>
      <div className={styles.behavior}>
        <label className={styles.checkbox}><input type="checkbox" checked={form.admin} onChange={(event) => setForm((form) => ({ ...form, admin: event.target.checked }))} /><span>Admin API<span className={styles.checkboxHelp}>Show registered management actions to the Admin audience.</span></span></label>
        <label className={styles.checkbox}><input type="checkbox" checked={form.checkout} onChange={(event) => setForm((form) => ({ ...form, checkout: event.target.checked }))} /><span>Checkout API<span className={styles.checkboxHelp}>Use this response for checkout rather than ordinary records.</span></span></label>
        <label className={styles.checkbox}><input type="checkbox" checked={form.realtime} onChange={(event) => setForm((form) => ({ ...form, realtime: event.target.checked }))} /><span>WebSocket / live updates<span className={styles.checkboxHelp}>Connect to the registered WebSocket or event stream.</span></span></label>
        {form.checkout && <div className={ui.gridTwo}><label className={ui.field}><span className={ui.label}>Web checkout URL</span><input className={ui.input} value={form.checkoutUrl} onChange={(event) => edit("checkoutUrl", event.target.value)} /></label><label className={ui.field}><span className={ui.label}>Mobile app link (Universal / App Link)</span><input className={ui.input} placeholder="https://shop.example.com/checkout" value={form.mobileLink} onChange={(event) => edit("mobileLink", event.target.value)} /><span className={ui.help}>{/^[a-z][a-z0-9+.-]*:\/\//i.test(form.mobileLink.trim()) && !/^https?:\/\//i.test(form.mobileLink.trim()) ? "Custom schemes may be blocked by AI hosts. Prefer an HTTPS Universal/App Link with a web fallback." : "Prefer an HTTPS Universal Link (iOS) or App Link (Android)."}</span></label></div>}
        {form.realtime && <label className={ui.field}><span className={ui.label}>WebSocket / event-stream URL</span><input className={ui.input} value={form.streamUrl} onChange={(event) => edit("streamUrl", event.target.value)} placeholder="wss://api.example.com/updates" /></label>}
      </div>
      <div className={styles.tabs} aria-label="API editor sections">{[["request", "Request"], ["auth", "Authentication"], ["description", "Tool description"], ["sample", "Sample response"]].map(([key, label]) => <button type="button" key={key} className={tab === key ? styles.tabActive : styles.tab} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}</div>
      <div hidden={tab !== "request"} className={styles.fieldGroups}>
        {form.method === "PUT" && bodyMode !== "multipart" && <label className={styles.checkbox}><input type="checkbox" checked={form.partialUpdates} onChange={(event) => setForm((current) => ({ ...current, partialUpdates: event.target.checked }))} /><span>This PUT endpoint preserves omitted fields. Allow partial inline edits only when the upstream API documents this behavior.</span></label>}
        {(["params", "headers", "body"] as const).map((key) => <div key={key}>{initialFields[key].error && <p className={ui.notice}>{initialFields[key].error}</p>}<ApiFieldsEditor label={key === "params" ? "Parameters" : key === "headers" ? "Headers" : "Body"} rows={fields[key]} dynamic={key !== "headers"} bodyMode={key === "body" ? bodyMode : undefined} onBodyModeChange={key === "body" ? setBodyMode : undefined} onPendingChange={(pending) => setPendingJson((current) => ({ ...current, [key]: pending }))} onChange={(rows) => { setFields((current) => ({ ...current, [key]: rows })); setDirtyFields((current) => current.includes(key) ? current : [...current, key]); }} /></div>)}</div>
      <div hidden={tab !== "auth"} className={styles.fieldGroups}>
        <label className={ui.field}><span className={ui.label}>Authentication type</span><select className={ui.select} value={form.auth} onChange={(event) => { edit("auth", event.target.value); setSecret(""); setBasicUsername(""); }}>{!authOptions.includes(form.auth) && <option>{form.auth}</option>}{authOptions.map((option) => <option key={option}>{option}</option>)}</select></label>
        {form.auth === "API Key" && <label className={ui.field}><span className={ui.label}>API key header</span><input className={ui.input} value={form.authHeader} onChange={(event) => edit("authHeader", event.target.value)} /></label>}
        {form.auth.includes("OAuth") && <>{form.auth === "User OAuth" && <OAuthCallbackGuide compact />}<label className={ui.field}><span className={ui.label}>Token URL</span><input className={ui.input} value={form.tokenUrl} onChange={(event) => edit("tokenUrl", event.target.value)} /></label>{form.auth === "User OAuth" && <label className={ui.field}><span className={ui.label}>Authorization URL</span><input className={ui.input} value={form.authorizationUrl} onChange={(event) => edit("authorizationUrl", event.target.value)} /></label>}<div className={ui.gridTwo}><label className={ui.field}><span className={ui.label}>Client ID</span><input className={ui.input} value={form.clientId} onChange={(event) => edit("clientId", event.target.value)} /></label><label className={ui.field}><span className={ui.label}>Scopes (space separated)</span><input className={ui.input} value={form.scopes} onChange={(event) => edit("scopes", event.target.value)} /></label></div></>}
        {form.auth === "Basic Auth" && <label className={ui.field}><span className={ui.label}>Basic username / email</span><input autoComplete="username" className={ui.input} value={basicUsername} placeholder={configured ? "Fill only when replacing stored credentials" : "Username or email"} onChange={(event) => setBasicUsername(event.target.value)} /></label>}
        {form.auth !== "No Auth" && <label className={ui.field}><span className={ui.label}>{form.auth.includes("OAuth") ? "Client secret" : form.auth === "API Key" ? "API key" : form.auth === "Basic Auth" ? "Password / API token" : "Bearer token"}</span><input type="password" autoComplete="new-password" className={ui.input} value={secret} placeholder={configured ? "Leave blank to keep the stored credential" : "Enter a credential"} onChange={(event) => setSecret(event.target.value)} /><span className={ui.help}>New credentials are held only in this editor and sent to your backend when you save.</span></label>}
        {configured && <label className={styles.checkbox}><input type="checkbox" checked={clearCredentials} onChange={(event) => setClearCredentials(event.target.checked)} /><span>Remove the stored API credentials when saving</span></label>}
      </div>
      <div hidden={tab !== "description"}><label className={ui.field}><span className={ui.label}>MCP tool description</span><textarea rows={6} className={ui.textarea} value={form.description} onChange={(event) => edit("description", event.target.value)} /><span className={ui.help}>{api ? "Describe the operation, required inputs and side effects. The existing tool identifier is preserved." : "Leave this blank to draft a description from the API name, method and input fields when you add it."}</span></label></div>
      <div hidden={tab !== "sample"} className={styles.sampleFields}>
        <label className={ui.field}>
          <span className={ui.label}>Sample response JSON</span>
          <textarea className={`${ui.textarea} ${ui.mono}`} rows={10} value={sample} disabled={saving} spellCheck={false}
            aria-invalid={Boolean(sampleError)} aria-describedby={`${sampleHelpId}${sampleError ? ` ${sampleHelpId}-error` : ""}`}
            onChange={(event) => editSample(event.target.value)} />
        </label>
        <p id={sampleHelpId} className={ui.help}>Paste or upload non-sensitive JSON. A sample describes the response shape; it is not a live test. Leave it empty to remove an existing sample.</p>
        <label className={ui.field}>
          <span className={ui.label}>Upload sample JSON</span>
          <input className={ui.input} type="file" accept="application/json,.json" disabled={saving} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void loadSample(file);
          }} />
        </label>
        {readingSample && <p className={ui.help} role="status">Reading sample…</p>}
        {sampleError && <p id={`${sampleHelpId}-error`} className={ui.error} role="alert">{sampleError}</p>}
        {onAnalyzeSample && <div className={ui.actions}>
          <button type="button" className={ui.button} disabled={saving || readingSample || requestChanged || pendingFields || !sample.trim()} onClick={analyzeSample}><FileJsonIcon size={15} />Analyze & save sample</button>
          <p className={ui.help}>{requestChanged || pendingFields ? "Save request changes before analyzing this sample." : "Sends the sample to the configured schema analyzer; it does not call the API."}</p>
        </div>}
      </div>
      {(localError || error) && <p role="alert" className={ui.error}>{localError || error}</p>}
    </div>
  </WorkspaceDialog>;
}
