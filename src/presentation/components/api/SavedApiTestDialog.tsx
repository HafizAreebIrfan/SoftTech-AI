import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { HttpStatusError } from "../../../adapters/api/httpClient";
import { listRegisteredSimulationTools, runLiveMcpSimulation, type McpExecutionResult } from "../../../adapters/mcp/mcpClient";
import { savedApiId } from "../../../domain/company/apiManagementEditor";
import type { CompanySnapshot, SavedApi } from "../../../domain/company/companySnapshot";
import { useAuthStore } from "../../../infrastructure/store/authStore";
import type { ApiBodyMode } from "../../../types/apiBody.types";
import { validateMultipartRun } from "../../../utils/mcp/multipartRun";
import { parseSavedApiTestArguments, verifySavedApiTestTool, type SavedApiTestTool } from "../../../utils/mcp/savedApiTest";
import ui from "../../../styles/workspace.module.css";
import styles from "../../../styles/savedApiTestDialog.module.css";
import { WorkspaceDialog } from "../company/WorkspaceDialog";
import { MultipartRunFields } from "./MultipartRunFields";

interface SavedApiTestDialogProps {
  company: CompanySnapshot;
  api: SavedApi;
  onClose: () => void;
}

const sessionChanged = "Sign in to the owning workspace, then reopen this test.";
const stale = "The saved configuration changed. Close this test, refresh API management, and reopen it.";
const unverified = "The exact saved API tool could not be verified. Refresh API management and reopen the test. No request was sent.";
const unconfirmed = "The request outcome could not be confirmed. Check the destination before sending another request.";
const description = "Send a live request to the saved destination. Any saved credentials stay on the server; the response body is not shown.";
const methods = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

function ownsSession(state: ReturnType<typeof useAuthStore.getState>, companyId: string) {
  return companyId.length > 0 && companyId === companyId.trim() && state.authReady && state.isAuthenticated && state.user?.id === companyId;
}

export function SavedApiTestDialog({ company, api, onClose }: SavedApiTestDialogProps) {
  const owns = useAuthStore((state) => ownsSession(state, company._id));
  const apiId = savedApiId(api);
  const matches = apiId ? company.apis.filter((candidate) => savedApiId(candidate) === apiId) : [];
  const saved = matches.length === 1 ? matches[0] : undefined;
  const bodyMode = saved?.bodyMode === undefined ? "json" : saved.bodyMode;
  const revision = company.updatedAt;
  const title = `Test ${saved?.name || "saved API"}`;
  const valid = saved && apiId && typeof revision === "string" && Number.isFinite(Date.parse(revision)) &&
    (bodyMode === "json" || bodyMode === "multipart");
  if (!owns || !valid) return <WorkspaceDialog title={title} description={description} onClose={onClose} footer={
    <button type="button" className={ui.button} onClick={onClose}>Close</button>
  }><p role="alert" className={ui.error}>{owns ? unverified : sessionChanged}</p></WorkspaceDialog>;

  return <SavedApiRequestTest key={JSON.stringify([company._id, apiId, revision, bodyMode])} api={saved}
    companyId={company._id} apiId={apiId} revision={revision} bodyMode={bodyMode} title={title} onClose={onClose} />;
}

type Verification = { kind: "loading" } | { kind: "ready"; tool: SavedApiTestTool } | { kind: "blocked"; message: string };
interface Receipt { success: boolean; message: string; httpStatus?: number; latencyMs?: number }

function blockedRequest(status: number | undefined) {
  if (status === 409) return stale;
  if (status === 401 || status === 403) return sessionChanged;
  if (status === 404) return "The registered tool is no longer available. Refresh API management and reopen the test.";
}

function readReceipt(outcome: McpExecutionResult, toolName: string): Receipt {
  if (outcome.answerSource !== "fallback" || outcome.toolName !== toolName) return { success: false, message: unconfirmed };
  const rawStatus = outcome.httpStatus;
  const httpStatus = rawStatus !== undefined && Number.isInteger(rawStatus) && rawStatus >= 100 && rawStatus <= 599 ? rawStatus : undefined;
  const latencyMs = Number.isFinite(outcome.latencyMs) && outcome.latencyMs >= 0 ? outcome.latencyMs : undefined;
  const success = Boolean(outcome.success && httpStatus && httpStatus >= 200 && httpStatus < 300 && httpStatus !== 202);
  const message = success ? "The saved API request completed."
    : httpStatus === 202 ? "The destination accepted the request, but completion is not confirmed. Check the destination before sending it again."
    : httpStatus === 401 || httpStatus === 403 ? "The destination denied access. Check the saved authentication and permissions."
    : httpStatus !== undefined && httpStatus >= 400 ? "The saved destination returned an error."
    : httpStatus !== undefined && httpStatus >= 300 ? "The saved destination returned a redirect. The test did not follow it."
    : httpStatus === undefined && outcome.answer === "The API test could not authorize with the saved credentials. The registered request was not sent."
      ? "The test could not authorize the saved API. No request was sent to the registered action."
    : outcome.requestStatus === 413 ? "The request exceeded the upload limit. Check the selected files and inputs."
    : outcome.requestStatus === 400 || outcome.requestStatus === 415 || outcome.requestStatus === 422 ? "The test request was rejected. Check the registered inputs."
    : outcome.requestStatus === 429 ? "The test rate limit was reached. Wait before sending another request."
    : unconfirmed;
  return { success, message, httpStatus, latencyMs };
}

function SavedApiRequestTest({ api, companyId, apiId, revision, bodyMode, title, onClose }: {
  api: SavedApi; companyId: string; apiId: string; revision: string; bodyMode: ApiBodyMode; title: string; onClose: () => void;
}) {
  const formId = useId();
  const argsId = useId();
  // The parent keys this form by the exact saved API and revision. Keep that
  // snapshot bound to discovery and confirmation until the key changes.
  const [savedApi] = useState(api);
  const jsonInput = useRef<HTMLTextAreaElement>(null);
  const discovery = useRef<AbortController | null>(null);
  const sending = useRef(false);
  const [verification, setVerification] = useState<Verification>({ kind: "loading" });
  const [json, setJson] = useState("{}");
  const [textArgs, setTextArgs] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<ReadonlyMap<string, File>>(() => new Map());
  const [filePickerKey, setFilePickerKey] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [inputError, setInputError] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const tool = verification.kind === "ready" ? verification.tool : undefined;
  const method = typeof savedApi.method === "string" ? savedApi.method.toUpperCase() : "";

  useEffect(() => {
    if (!ownsSession(useAuthStore.getState(), companyId)) {
      setVerification({ kind: "blocked", message: sessionChanged });
      return;
    }
    const controller = new AbortController();
    discovery.current = controller;
    const isActive = () => !controller.signal.aborted && ownsSession(useAuthStore.getState(), companyId);
    void listRegisteredSimulationTools(companyId, revision).then((tools) => {
      if (!isActive()) return;
      const registered = verifySavedApiTestTool(tools, savedApi, apiId, bodyMode);
      setVerification(registered ? { kind: "ready", tool: registered } : { kind: "blocked", message: unverified });
    }).catch((error: unknown) => {
      if (!isActive()) return;
      const reason = error instanceof HttpStatusError ? blockedRequest(error.status)
        : error instanceof Error && error.message === "The saved configuration changed. Reopen the test to load the current tool." ? stale : undefined;
      setVerification({ kind: "blocked", message: reason || unverified });
    });
    return () => controller.abort();
  }, [apiId, bodyMode, companyId, revision, savedApi]);

  const changeArguments = () => {
    setConfirmed(false);
    setInputError("");
    setReceipt(null);
  };

  const run = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const controller = discovery.current;
    if (!tool || !confirmed || sending.current || !controller || controller.signal.aborted) return;
    setConfirmed(false);
    setReceipt(null);
    setInputError("");
    let args: Record<string, unknown>;
    if (tool.bodyMode === "multipart") {
      const invalid = validateMultipartRun(tool.descriptor, textArgs, files);
      if (invalid) { setInputError(invalid); return; }
      args = textArgs;
    } else {
      const parsed = parseSavedApiTestArguments(json, tool.fields);
      if ("error" in parsed) { setInputError(parsed.error); jsonInput.current?.focus(); return; }
      args = parsed.args;
    }
    if (!ownsSession(useAuthStore.getState(), companyId)) {
      setVerification({ kind: "blocked", message: sessionChanged });
      return;
    }
    sending.current = true;
    setBusy(true);
    const isActive = () => !controller.signal.aborted && ownsSession(useAuthStore.getState(), companyId);
    try {
      const outcome = await runLiveMcpSimulation({
        companyId, toolName: tool.name, prompt: "", args, mode: "api-test", expectedApiId: apiId, expectedUpdatedAt: revision,
        ...(tool.bodyMode === "multipart" && { files }),
      });
      if (!isActive()) return;
      const blocked = blockedRequest(outcome.requestStatus);
      if (blocked) setVerification({ kind: "blocked", message: blocked });
      else setReceipt(readReceipt(outcome, tool.name));
    } catch {
      if (isActive()) setReceipt({ success: false, message: unconfirmed });
    } finally {
      sending.current = false;
      if (!controller.signal.aborted) {
        if (tool.bodyMode === "multipart") {
          setFiles(new Map());
          setFilePickerKey((key) => key + 1);
        }
        setBusy(false);
      }
    }
  };

  const close = () => { if (!sending.current) onClose(); };
  return <WorkspaceDialog title={title} description={description} onClose={close} footer={<>
    <button type="button" className={ui.button} disabled={busy} onClick={close}>Close</button>
    {tool && <button type="submit" form={formId} className={ui.primary} disabled={busy || !confirmed}>{busy ? "Sending…" : "Send test request"}</button>}
  </>}>
    <form id={formId} className={ui.form} onSubmit={run}>
      <div className={styles.target}>
        {methods.has(method) && <span className={ui.badge}>{method}</span>}
        <span className={ui.badge}>{bodyMode === "multipart" ? "Form data" : "Standard request"}</span>
        {tool && <span className={ui.help}>Registered tool: <code className={ui.mono}>{tool.name}</code></span>}
      </div>
      {verification.kind === "loading" && <p role="status" className={ui.help}>Verifying the saved API…</p>}
      {verification.kind === "blocked" && <p role="alert" className={ui.error}>{verification.message}</p>}
      {tool?.bodyMode === "multipart" && <>
        <MultipartRunFields key={filePickerKey} tool={tool.descriptor} args={textArgs} files={files} disabled={busy}
          onArgsChange={(values) => { changeArguments(); setTextArgs(values); }}
          onFilesChange={(values) => { changeArguments(); setFiles(values); }} />
        <p className={ui.help}>Files are used for this request only and cleared after the test.</p>
      </>}
      {tool?.bodyMode === "json" && (tool.fields.length > 0 ? <div className={`${ui.field} ${styles.arguments}`}>
        <label htmlFor={argsId} className={ui.label}>JSON arguments</label>
        <p id={`${argsId}-help`} className={ui.help}>Use approved test data. Enter a JSON object with these exact keys. Omit optional keys you do not need.</p>
        <ul className={styles.names} aria-label="Registered argument names">
          {tool.fields.map(({ name, required }) => <li key={name} className={`${ui.badge} ${styles.name}`}>
            <code className={ui.mono}>{name}</code>{required ? "Required" : "Optional"}
          </li>)}
        </ul>
        <textarea id={argsId} ref={jsonInput} className={`${ui.textarea} ${ui.mono}`} rows={5} value={json} spellCheck={false}
          autoComplete="off" autoCapitalize="off" disabled={busy} aria-invalid={!!inputError}
          aria-describedby={`${argsId}-help${inputError ? ` ${argsId}-error` : ""}`}
          onChange={(event) => { changeArguments(); setJson(event.target.value); }} />
      </div> : <p className={ui.help}>This saved API does not need any input values.</p>)}
      {inputError && <p id={`${argsId}-error`} role="alert" className={ui.error}>{inputError}</p>}
      {tool && <label className={`${ui.notice} ${styles.confirmation}`}>
        <input type="checkbox" checked={confirmed} disabled={busy} onChange={(event) => setConfirmed(event.target.checked)} />
        <span><strong>I confirm sending this live request</strong>The request may change data at the saved destination, even if the method is GET.</span>
      </label>}
      {busy && <p role="status" className={ui.help}>Waiting for the saved destination…</p>}
      {receipt && <div role={receipt.success ? "status" : "alert"} className={`${styles.receipt} ${receipt.success ? `${ui.badge} ${ui.successBadge}` : ui.error}`}>
        <p>{receipt.message}</p>
        {(receipt.httpStatus !== undefined || receipt.latencyMs !== undefined) && <p className={styles.metrics}>
          {receipt.httpStatus !== undefined && <span>HTTP {receipt.httpStatus}</span>}
          {receipt.latencyMs !== undefined && <span>Elapsed: {receipt.latencyMs} ms</span>}
        </p>}
      </div>}
    </form>
  </WorkspaceDialog>;
}
