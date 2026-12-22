import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { BracesIcon as Braces, ChevronDownIcon as ChevronDown, FileJsonIcon as FileJson, KeyIcon, PencilIcon as Pencil, Plus, RefreshIcon as RefreshCw, SearchIcon as Search, SparklesIcon as Sparkles, TrashIcon as Trash2, UploadIcon } from "../../../../assets/icons";
import { analyzeSingleCompanyApi } from "../../../../adapters/api/authApi";
import { manageCompanyApi, importCompanyApis, saveCompanyApiDisplay, updateCompanyApisAuth, type ApiDisplayUpdate } from "../../../../adapters/api/companyManagementApi";
import { prepareCompanyApiImport, type CompanyApiImportPreview } from "../../../../domain/company/companyApiImport";
import { hasSampleResponse, savedApiId, selectSavedTestApi } from "../../../../domain/company/apiManagementEditor";
import type { ApiConnection } from "../../../../interfaces/auth/signup.interface";
import { ApiImportModal } from "../../../components/auth/ApiImportModal";
import { useCompanySnapshot, useSaveCompanySnapshot } from "../../../../hooks/useCompanySnapshot";
import { authenticationLabel, type CompanySnapshot, type SavedApi } from "../../../../domain/company/companySnapshot";
import { resolveApiUiPreferences } from "../../../../utils/mcp/apiUiPreferences";
import { generateNewMcpDescription, formatMcpDescriptionWithAi } from "../../../../utils/mcp";
import { useAuthStore } from "../../../../infrastructure/store/authStore";
import { useErrorStore } from "../../../../infrastructure/store/errorStore";
import { ApiEditor } from "../../../components/api/ApiEditor";
import { BulkAuthModal } from "../../../components/api/BulkAuthModal";
import { SavedApiTestDialog } from "../../../components/api/SavedApiTestDialog";
import type { BulkAuthChanges, BulkAuthTarget } from "../../../../types/bulkAuth.types";
import { CompanyDataState } from "../../../components/company/CompanyDataState";
import { WorkspaceDialog } from "../../../components/company/WorkspaceDialog";
import ui from "../../../../styles/workspace.module.css";
import styles from "../../../../styles/apiManagement.module.css";

interface Props { embedMode?: boolean; onNavigateToUpgrade?: () => void; onNavigateToSimulation?: () => void; }
type EditorState = { api?: SavedApi; snapshot: CompanySnapshot; initialDescription?: string; initialSection?: "sample" };
type TestTarget = { api: SavedApi; snapshot: CompanySnapshot };
const apiKey = (api: SavedApi, index = 0) => savedApiId(api) || String(api.mcpToolName || `unidentified-${index}`);

export default function ApiManagement({ embedMode = false, onNavigateToUpgrade, onNavigateToSimulation }: Props) {
  const navigate = useNavigate();
  const query = useCompanySnapshot();
  const saveSnapshot = useSaveCompanySnapshot();
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState("");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [importState, setImportState] = useState<{ snapshot: CompanySnapshot; preview?: CompanyApiImportPreview } | null>(null);
  const importGuard = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const editGuard = useRef(false);
  const [remove, setRemove] = useState<{ api: SavedApi; snapshot: CompanySnapshot } | null>(null);
  const [testTarget, setTestTarget] = useState<TestTarget | null>(null);
  const [bulkAuthSnapshot, setBulkAuthSnapshot] = useState<CompanySnapshot | null>(null);
  const bulkAuthGuard = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [legacyDraft, setLegacyDraft] = useState(false);
  const [widgetDrafts, setWidgetDrafts] = useState<Record<string, Pick<SavedApi, "isWidgetEnabled" | "isMapViewEnabled">>>({});
  const [draftBase, setDraftBase] = useState<CompanySnapshot | null>(null);
  const savingDisplay = useRef(false);
  const isServerOffline = useErrorStore((state) => state.isServerOffline);
  const company = query.data;

  useEffect(() => {
    if (!company?._id) return;
    try {
      const raw = localStorage.getItem(`softtech_apis_draft_${company._id}`);
      const draft = raw ? JSON.parse(raw) : null;
      setLegacyDraft(Boolean(draft && draft.isSaved === false && draft.unsavedIds?.length));
    } catch { setLegacyDraft(false); }
  }, [company?._id]);
  useEffect(() => {
    if (importState && useAuthStore.getState().user?.id !== importState.snapshot._id) { setImportState(null); setError(""); setMessage(""); }
  }, [company?._id, importState]);

  const preventNavigation = Boolean(editor || testTarget || importState || bulkAuthSnapshot || Object.keys(widgetDrafts).length);
  useEffect(() => {
    if (!preventNavigation) return;
    const protect = (event: Event) => event.preventDefault();
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault(); event.returnValue = "";
    };
    window.addEventListener("company-before-navigate", protect);
    window.addEventListener("beforeunload", unload);
    return () => { window.removeEventListener("company-before-navigate", protect); window.removeEventListener("beforeunload", unload); };
  }, [preventNavigation]);

  const prepareImport = (apis: ApiConnection[]) => {
    if (!importState || useAuthStore.getState().user?.id !== importState.snapshot._id) throw new Error("The active company changed. Reopen the import dialog.");
    const preview = prepareCompanyApiImport(importState.snapshot, apis);
    setImportState({ ...importState, preview });
  };
  const saveImport = async () => {
    if (!importState?.preview || importGuard.current) return;
    const { snapshot, preview } = importState;
    if (useAuthStore.getState().user?.id !== snapshot._id) { setError("The active company changed. Reopen the import dialog."); return; }
    importGuard.current = true;
    setBusy(true); setError("");
    try {
      const response = await importCompanyApis(snapshot, preview.apis);
      saveSnapshot(response.data, snapshot._id);
      if (mounted.current && useAuthStore.getState().user?.id === snapshot._id) {
        setImportState(null);
        setMessage(`${preview.apis.length} APIs imported. Existing APIs were kept. Imported tools are text-only until reviewed; reconnect MCP clients after enabling them.`);
      }
    } catch (error) {
      if (mounted.current && useAuthStore.getState().user?.id === snapshot._id) setError(error instanceof Error ? error.message : "Could not import the selected APIs.");
    } finally {
      importGuard.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const persist = async (snapshot: CompanySnapshot, action: "create" | "update" | "delete", api?: SavedApi, changes?: Record<string, unknown>) => {
    const response = await manageCompanyApi(snapshot, action, api, changes);
    if (useAuthStore.getState().user?.id !== snapshot._id) throw new Error("The active company changed. Refresh this workspace.");
    return saveSnapshot(response.data, snapshot._id);
  };
  const editSave = async (changes: Record<string, unknown>, openTest = false) => {
    if (!editor || editGuard.current) return;
    const { snapshot, api } = editor;
    if (useAuthStore.getState().user?.id !== snapshot._id) { setError("The active company changed. Reopen the editor."); return; }
    editGuard.current = true;
    setBusy(true); setError(""); setMessage("");
    try {
      const needsSave = !api || Object.keys(changes).length > 0;
      const latest = needsSave ? await persist(snapshot, api ? "update" : "create", api, changes) : snapshot;
      if (!mounted.current) return;
      setEditor(null);
      if (needsSave) setMessage("API saved. Reconnect existing MCP clients to load changed tool definitions.");
      if (openTest) {
        const saved = selectSavedTestApi(snapshot, latest, api);
        if (saved) setTestTarget({ api: saved, snapshot: latest });
        else setError("The saved API could not be uniquely verified for testing. Refresh the API list. No test request was sent.");
      }
    } catch (err) {
      if (mounted.current) setError(err instanceof Error ? err.message : "Could not save the API.");
    } finally {
      editGuard.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const deleteApi = async () => {
    if (!remove) return;
    setBusy(true); setError("");
    try { await persist(remove.snapshot, "delete", remove.api); setRemove(null); setMessage("API deleted. Reconnect existing MCP clients to refresh their tool list."); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not delete this API."); }
    finally { setBusy(false); }
  };
  const toggle = (api: SavedApi, field: "isWidgetEnabled" | "isMapViewEnabled", value: boolean) => {
    if (!company || savingDisplay.current) return;
    if (!Object.keys(widgetDrafts).length) setDraftBase(company);
    setWidgetDrafts((current) => ({ ...current, [apiKey(api)]: { ...current[apiKey(api)], [field]: value } }));
  };
  const toggleAll = (enabled: boolean) => {
    if (!company || savingDisplay.current) return;
    const eligible = company.apis.filter((api) => api.bodyMode !== "multipart" &&
      (Object.hasOwn(widgetDrafts, apiKey(api)) || resolveApiUiPreferences({}, api).isWidgetEnabled !== enabled));
    if (!eligible.length) return;
    if (!Object.keys(widgetDrafts).length) setDraftBase(company);
    setWidgetDrafts((current) => Object.fromEntries(eligible.map((api) => [apiKey(api), { ...current[apiKey(api)], isWidgetEnabled: enabled }])));
  };
  const saveWidgets = async () => {
    if (!draftBase || savingDisplay.current || busy) return;
    if (useAuthStore.getState().user?.id !== draftBase._id) { setError("The active company changed. Refresh this workspace."); return; }
    savingDisplay.current = true;
    setBusy(true); setError(""); setMessage("");
    try {
      const updates: ApiDisplayUpdate[] = Object.entries(widgetDrafts).map(([key, changes]) => {
        const matches = draftBase.apis.filter((api) => apiKey(api) === key);
        const api = matches[0];
        if (matches.length !== 1 || api.bodyMode === "multipart") throw new Error("An API changed. Discard these display edits and refresh.");
        const id = savedApiId(api);
        if (id) return { apiId: id, ...changes };
        if (api.mcpToolName) return { mcpToolName: api.mcpToolName, ...changes };
        throw new Error("One API has no saved identifier. Refresh and reopen its configuration before changing display preferences.");
      });
      if (!updates.length) return;
      const response = await saveCompanyApiDisplay(draftBase, updates);
      if (!mounted.current || useAuthStore.getState().user?.id !== draftBase._id) return;
      saveSnapshot(response.data, draftBase._id);
      setWidgetDrafts({});
      setDraftBase(null);
      setMessage("Display preferences saved to the company record.");
    } catch (err) {
      if (mounted.current && useAuthStore.getState().user?.id === draftBase._id) setError(err instanceof Error ? err.message : "Could not save display preferences.");
    } finally {
      savingDisplay.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const saveBulkAuth = async (targets: BulkAuthTarget[], authChanges: BulkAuthChanges) => {
    if (!bulkAuthSnapshot || bulkAuthGuard.current) return;
    const snapshot = bulkAuthSnapshot;
    if (useAuthStore.getState().user?.id !== snapshot._id) {
      setError("The active company changed. Reopen the authentication editor.");
      return;
    }
    bulkAuthGuard.current = true;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await updateCompanyApisAuth(snapshot, targets, authChanges);
      if (!mounted.current || useAuthStore.getState().user?.id !== snapshot._id) return;
      saveSnapshot(response.data, snapshot._id);
      setBulkAuthSnapshot(null);
      setMessage(`Authentication updated for ${targets.length} API${targets.length === 1 ? "" : "s"}. Reconnect existing MCP clients to use the updated credentials.`);
    } catch (err) {
      if (mounted.current && useAuthStore.getState().user?.id === snapshot._id) {
        setError(err instanceof Error ? err.message : "Could not update authentication for the selected APIs.");
      }
    } finally {
      bulkAuthGuard.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const analyzeSample = async (sampleJson: string) => {
    if (!editor?.api || editGuard.current) return;
    const { api, snapshot } = editor;
    const id = savedApiId(api);
    const chosen = selectSavedTestApi(snapshot, snapshot, api);
    if (!chosen || query.data?.updatedAt !== snapshot.updatedAt || useAuthStore.getState().user?.id !== snapshot._id) {
      setError("The saved configuration changed. Refresh and reopen the editor before analyzing.");
      return;
    }
    editGuard.current = true;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await analyzeSingleCompanyApi(snapshot._id, snapshot.apis.indexOf(chosen), sampleJson, id, snapshot.updatedAt ?? undefined);
      if (!response.success) throw new Error(response.message || "Analysis failed.");
      await query.refetch();
      if (mounted.current && useAuthStore.getState().user?.id === snapshot._id) {
        setEditor(null);
        setMessage("Sample analyzed and schema saved. No upstream API test was run.");
      }
    } catch (err) {
      if (mounted.current) setError(err instanceof Error ? err.message : "Could not analyze the sample response.");
    } finally {
      editGuard.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const generateDescription = (api: SavedApi, polish: boolean) => {
    if (!company) return;
    const input = { apiName: String(api.name || ""), method: String(api.method || "GET"), endpoint: String(api.endpoint || ""), companyName: company.companyName, params: api.params, body: api.body, apiSchema: api.apiSchema };
    const description = polish ? formatMcpDescriptionWithAi(String(api.mcpDescription || ""), input as any) : generateNewMcpDescription(input as any);
    setEditor({ api, initialDescription: description, snapshot: company });
    setError("");
  };
  if (!company) return <CompanyDataState loading={query.isPending} error={query.error} onRetry={() => query.refetch()} />;
  const hasDrafts = Object.keys(widgetDrafts).length > 0;
  const actionsLocked = busy || isServerOffline || hasDrafts || Boolean(editor || testTarget || remove || importState || bulkAuthSnapshot);
  const hasWidgetTools = company.apis.some((api) => api.bodyMode !== "multipart");
  const filtered = company.apis.filter((api) => `${api.name} ${api.endpoint} ${api.method} ${api.mcpToolName}`.toLowerCase().includes(search.toLowerCase()));
  return <div className={`${ui.page} ${!embedMode ? styles.standalone : ""}`}>
    <div className={ui.pageHeader}><div><h1 className={ui.title}>API management</h1><p className={ui.description}>Manage the requests behind your MCP tools. Credentials stay on your server.</p></div><div className={ui.actions}><button type="button" className={ui.button} disabled={actionsLocked} onClick={() => { setError(""); setImportState({ snapshot: company }); }}><UploadIcon size={16} />Import APIs</button><button type="button" className={ui.primary} disabled={actionsLocked} onClick={() => { setError(""); setEditor({ snapshot: company }); }}><Plus size={16} />Add API</button></div></div>
    {legacyDraft && <p className={ui.notice}>An older unsaved draft is still stored in this browser. It has not replaced the server configuration and will not be deleted automatically. Review the saved APIs before making new edits.</p>}
    {message && <p className={styles.feedback} role="status">{message}</p>}
    {error && !editor && !remove && !testTarget && !importState && !bulkAuthSnapshot && <p className={ui.error} role="alert">{error}</p>}
    {hasDrafts && <div className={styles.draftBanner}><span>{Object.keys(widgetDrafts).length} APIs have unsaved display changes.</span><div className={ui.actions}><button type="button" className={ui.button} disabled={busy} onClick={() => { setWidgetDrafts({}); setDraftBase(null); }}>Discard</button><button className={ui.primary} disabled={busy || isServerOffline} type="button" onClick={saveWidgets}>{busy ? "Saving…" : "Save display changes"}</button></div></div>}
    <div className={styles.toolbar}><label className={styles.search}><Search size={16} /><input className={ui.input} aria-label="Search APIs" placeholder="Search by name, path or method" value={search} onChange={(event) => setSearch(event.target.value)} /></label><button className={ui.button} type="button" onClick={() => query.refetch()} disabled={busy || isServerOffline || query.isFetching || hasDrafts}><RefreshCw size={15} />Refresh</button><span className={styles.apiCount}>{company.apis.length} saved APIs</span></div>
    <div className={ui.actions}><button className={ui.button} type="button" disabled={busy || isServerOffline || !hasWidgetTools} onClick={() => toggleAll(true)}>Enable all widgets</button><button className={ui.button} type="button" disabled={busy || isServerOffline || !hasWidgetTools} onClick={() => toggleAll(false)}>Text only for all</button><button className={ui.button} type="button" disabled={actionsLocked || !company.apis.length} onClick={() => { setError(""); setBulkAuthSnapshot(company); }}><KeyIcon size={15} />Update authentication</button></div>
    <div className={styles.apiList}>{filtered.map((api, index) => {
      const key = apiKey(api, index); const current = resolveApiUiPreferences(widgetDrafts[key] || {}, api);
      const hasSample = hasSampleResponse(api);
      const sampleAction = hasSample ? "Edit sample response" : "Add sample response";
      return <article key={key} className={styles.apiCard}><div className={styles.apiTop}><button className={styles.expand} type="button" aria-expanded={expanded === key} onClick={() => setExpanded(expanded === key ? "" : key)}><span className={styles.method} data-method={api.method}>{api.method || "GET"}</span><span className={styles.apiIdentity}><strong>{api.name || "Unnamed API"}</strong><span>{String(api.baseUrl || "")}{String(api.endpoint || "")}</span></span><ChevronDown size={16} className={expanded === key ? styles.rotated : ""} /></button><div className={ui.actions}><button type="button" className={ui.iconButton} aria-label={`Edit ${api.name}`} disabled={busy || hasDrafts} onClick={() => { setError(""); setEditor({ api, snapshot: company }); }}><Pencil size={15} /></button><button type="button" className={ui.iconButton} aria-label={`Delete ${api.name}`} disabled={busy || hasDrafts} onClick={() => { setError(""); setRemove({ api, snapshot: company }); }}><Trash2 size={15} /></button></div></div>
        <div className={styles.apiMeta}><span className={ui.mono}>{api.mcpToolName || "Tool identifier not recorded"}</span><span>{authenticationLabel(api.authType)}</span><span>{api.bodyMode === "multipart" ? "Form data · Upload status only" : current.isWidgetEnabled ? "Widget enabled" : "Text only"}</span></div>
        <div className={styles.rowActions}>
          <div className={styles.sampleResource}>
            <FileJson size={17} aria-hidden="true" />
            <div><strong>Sample response</strong><span>{hasSample ? "JSON saved" : "No JSON sample yet"}</span></div>
            <button type="button" className={ui.button} disabled={actionsLocked} onClick={() => { setError(""); setEditor({ api, snapshot: company, initialSection: "sample" }); }} aria-label={`${sampleAction}: ${api.name || "Unnamed API"}`}>{hasSample ? "Edit sample" : "Add sample"}</button>
          </div>
          <button type="button" className={ui.button} disabled={actionsLocked} onClick={() => { setError(""); setTestTarget({ api, snapshot: company }); }} aria-label={`Test API: ${api.name || "Unnamed API"}`}>Test API</button>
        </div>
        {expanded === key && <div className={styles.expanded}>{api.bodyMode === "multipart" ? <p className={ui.help}>Choose files in MCP simulation. Form-data tools return a status receipt instead of a widget.</p> : <div className={styles.displayControls}><label className={styles.toggle}><input type="checkbox" checked={current.isWidgetEnabled} disabled={busy} onChange={(event) => toggle(api, "isWidgetEnabled", event.target.checked)} /><span>Interactive widget</span></label><label className={styles.toggle}><input type="checkbox" checked={current.isMapViewEnabled} disabled={busy || !current.isWidgetEnabled} onChange={(event) => toggle(api, "isMapViewEnabled", event.target.checked)} /><span>Map preference</span></label><button className={ui.button} type="button" onClick={() => onNavigateToUpgrade ? onNavigateToUpgrade() : navigate({ to: "/upgrade" })}>Custom layouts</button></div>}
          <div className={styles.description}><h3>Tool description</h3><p>{api.mcpDescription || "No description recorded. Add one in the API editor."}</p></div>
          <div className={ui.actions}><button className={ui.button} type="button" disabled={busy || hasDrafts} onClick={() => generateDescription(api, false)}><Sparkles size={14} />Draft description</button><button className={ui.button} type="button" disabled={busy || hasDrafts || !api.mcpDescription} onClick={() => generateDescription(api, true)}>Polish description</button><button className={ui.button} type="button" onClick={() => onNavigateToSimulation ? onNavigateToSimulation() : navigate({ to: "/mcp_simulation" })}>Simulate</button></div>
        </div>}
      </article>;
    })}</div>
    {!filtered.length && <section className={`${ui.panel} ${ui.empty}`}><Braces size={26} /><h2>{company.apis.length ? "No matching APIs" : "Add your first API"}</h2><p>{company.apis.length ? "Try a different name, endpoint or method." : "Configure an endpoint, its inputs and authentication to make it available to your MCP clients."}</p></section>}
    {importState && !importState.preview && <ApiImportModal isOpen allowReplace={false} closeOnImport={false} hasExistingManualApis={company.apis.length > 0} onClose={() => setImportState(null)} onImport={prepareImport} />}
    {importState?.preview && <WorkspaceDialog title="Review API import" description="These endpoints will be appended in one save. Nothing in your existing API configuration will be replaced." onClose={() => { if (!importGuard.current) setImportState(null); }} footer={<><button className={ui.button} type="button" disabled={busy} onClick={() => setImportState(null)}>Cancel</button><button className={ui.primary} type="button" disabled={busy} onClick={saveImport}><UploadIcon size={15} />{busy ? "Importing…" : `Import ${importState.preview.apis.length} APIs`}</button></>}>
      <div className={ui.form}>
        <p className={ui.description}>{importState.snapshot.apis.length} saved APIs will be kept. {importState.preview.apis.length} new APIs will be added as text-only tools until you review their authentication and samples.</p>
        {importState.preview.skipped > 0 && <p className={ui.notice}>{importState.preview.skipped} existing or duplicate endpoints were skipped.</p>}
        {importState.preview.warnings.length > 0 && <ul className={styles.importWarnings}>{importState.preview.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
        <ul className={styles.importList}>{importState.preview.apis.map((api, index) => <li key={index}><span className={styles.method} data-method={String(api.method)}>{String(api.method)}</span><div><strong>{String(api.name)}</strong><span>{String(api.baseUrl)}{String(api.endpoint)}</span><small>{String(api.audience)} · {authenticationLabel(api.authType)}</small></div></li>)}</ul>
        {error && <p className={ui.error} role="alert">{error}</p>}
      </div>
    </WorkspaceDialog>}
    {editor && <ApiEditor api={editor.api} companyName={editor.snapshot.companyName} initialDescription={editor.initialDescription} initialSection={editor.initialSection}
      onClose={() => setEditor(null)} onSave={editSave} onAnalyzeSample={editor.api && savedApiId(editor.api) ? analyzeSample : undefined} saving={busy} error={error} />}
    {bulkAuthSnapshot && <BulkAuthModal apis={bulkAuthSnapshot.apis} saving={busy} error={error} onClose={() => { if (!bulkAuthGuard.current) setBulkAuthSnapshot(null); }} onSave={saveBulkAuth} />}
    {testTarget && <SavedApiTestDialog company={testTarget.snapshot} api={testTarget.api} onClose={() => setTestTarget(null)} />}
    {remove && <WorkspaceDialog title={`Delete ${remove.api.name || "API"}?`} description="This removes the API configuration from this company. It does not delete data in the upstream service." onClose={() => { if (!busy) setRemove(null); }} footer={<><button className={ui.button} type="button" disabled={busy} onClick={() => setRemove(null)}>Keep API</button><button className={ui.danger} type="button" disabled={busy} onClick={deleteApi}>{busy ? "Deleting…" : "Delete API"}</button></>}><p className={ui.description}>Existing MCP clients need to reconnect to refresh their tool definitions.</p>{error && <p className={ui.error} role="alert">{error}</p>}</WorkspaceDialog>}
  </div>;
}
