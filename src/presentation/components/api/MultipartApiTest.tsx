import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { listRegisteredSimulationTools, runLiveMcpSimulation, type McpExecutionResult } from "../../../adapters/mcp/mcpClient";
import { useSignupStore } from "../../../infrastructure/store/signupStore";
import type { MultipartApiTestProps, SavedMultipartTest } from "../../../interfaces/common/multipartApiTest.interface";
import { isMultipartSimulationTool, validateMultipartRun } from "../../../utils/mcp/multipartRun";
import { WorkspaceDialog } from "../company/WorkspaceDialog";
import { MultipartRunFields } from "./MultipartRunFields";
import ui from "../../../styles/workspace.module.css";
import styles from "../../../styles/multipartRun.module.css";

export function MultipartApiTest({ api, companyId }: MultipartApiTestProps) {
  const [open, setOpen] = useState(false);
  return <div className={styles.testPanel}>
    <h3 className={ui.panelTitle}>Test the upload</h3>
    <p className={ui.help}>Upload Sample is for response JSON. To send an actual file, save the API configuration, choose a file and confirm the action.</p>
    <div className={ui.actions}><button type="button" className={ui.button} disabled={!companyId} onClick={() => setOpen(true)}>Test API</button></div>
    {open && companyId && <MultipartTestDialog key={companyId} api={api} companyId={companyId} onClose={() => setOpen(false)} />}
  </div>;
}

function MultipartTestDialog({ api, companyId, onClose }: MultipartApiTestProps & { companyId: string; onClose: () => void }) {
  const formId = useId();
  const mount = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  const savedDraft = useRef<ReturnType<typeof useSignupStore.getState>["apisList"] | null>(null);
  const [saved, setSaved] = useState<SavedMultipartTest | null>(null);
  const [args, setArgs] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<ReadonlyMap<string, File>>(() => new Map());
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState<McpExecutionResult | null>(null);
  const fileInputs = saved?.tool._meta?.["openai/fileParams"];
  const needsFile = Array.isArray(fileInputs) && fileInputs.length > 0 && files.size === 0;
  useEffect(() => {
    const controller = new AbortController();
    mount.current = controller;
    return () => controller.abort();
  }, []);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current || !mount.current) return;
    const { signal } = mount.current;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const draft = useSignupStore.getState();
      if (draft.companyId !== companyId) throw new Error("The workspace changed. Reopen the test before saving.");
      const receipt = await draft.prepareMultipartTest(api.id);
      const tools = await listRegisteredSimulationTools(receipt.companyId, receipt.expectedUpdatedAt);
      if (signal.aborted) return;
      if (useSignupStore.getState().companyId !== companyId || useSignupStore.getState().apisList !== draft.apisList) {
        throw new Error("The draft changed. Save it again before testing.");
      }
      const matches = tools.filter((tool) => isMultipartSimulationTool(tool) && tool._meta?.["softtech/apiId"] === receipt.apiId);
      if (matches.length !== 1) throw new Error("The exact saved upload tool could not be verified. No file was sent.");
      savedDraft.current = draft.apisList;
      setSaved({ ...receipt, tool: matches[0] });
    } catch (cause) {
      if (!signal.aborted) setError(cause instanceof Error ? cause.message : "The upload tool could not be prepared.");
    } finally {
      inFlight.current = false;
      if (!signal.aborted) setBusy(false);
    }
  };

  const editInputs = () => { setConfirmed(false); setResult(null); setError(""); };
  const run = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!saved || !confirmed || inFlight.current || !mount.current) return;
    const current = useSignupStore.getState();
    if (current.companyId !== saved.companyId || current.apisList !== savedDraft.current) {
      setError("The draft changed. Close this test and save the current configuration before running it.");
      setConfirmed(false);
      return;
    }
    const invalid = validateMultipartRun(saved.tool, args, files) || (needsFile ? "Choose at least one file to test the upload." : undefined);
    if (invalid) { setError(invalid); return; }
    const { signal } = mount.current;
    inFlight.current = true;
    setBusy(true);
    setResult(null);
    setConfirmed(false);
    setError("");
    try {
      const outcome = await runLiveMcpSimulation({ companyId: saved.companyId, toolName: saved.tool.name, prompt: "", args, files, expectedUpdatedAt: saved.expectedUpdatedAt });
      if (!signal.aborted && useSignupStore.getState().companyId === saved.companyId) setResult(outcome);
    } catch {
      if (!signal.aborted) setError("The upload outcome was not confirmed. Check the destination before sending it again.");
    } finally {
      inFlight.current = false;
      if (!signal.aborted) {
        setFiles(new Map());
        setGeneration((value) => value + 1);
        setBusy(false);
      }
    }
  };

  return <WorkspaceDialog title={`Test ${api.apiName || "upload API"}`} description={saved
    ? "This runs the exact saved tool against its registered endpoint. The selected files are used for this run only."
    : "Save the API configurations on this step to load the registered tool. Saving does not send files or call the destination."}
    onClose={() => { if (!inFlight.current) onClose(); }} footer={<>
      <button type="button" className={ui.button} disabled={busy} onClick={onClose}>Close</button>
      <button type="submit" form={formId} className={ui.primary} disabled={busy || !!saved && (!confirmed || needsFile)}>
        {saved ? busy ? "Sending…" : "Send test request" : busy ? "Saving…" : "Save and load inputs"}
      </button>
    </>}>
    <form id={formId} className={styles.testPanel} aria-busy={busy} onSubmit={saved ? run : save}>
      <span className={ui.badge}>{api.apiMethod} · Form data</span>
      {saved && <>
        <MultipartRunFields key={generation} tool={saved.tool} args={args} files={files} disabled={busy}
          onArgsChange={(values) => { editInputs(); setArgs(values); }} onFilesChange={(values) => { editInputs(); setFiles(values); }} />
        <label className={styles.confirmation}><input type="checkbox" checked={confirmed} disabled={busy} onChange={(event) => setConfirmed(event.target.checked)} />
          <span>I confirm: run <strong>{saved.tool.name}</strong> against the saved destination{files.size ? ` with ${files.size} selected ${files.size === 1 ? "file" : "files"}` : ""}. This is a real action.</span>
        </label>
      </>}
      {error && <p role="alert" className={ui.error}>{error}</p>}
      {result && <p role="status" className={result.success ? `${ui.badge} ${ui.successBadge}` : ui.error}>{result.answer}</p>}
    </form>
  </WorkspaceDialog>;
}
