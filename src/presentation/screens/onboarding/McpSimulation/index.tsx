import { useEffect, useMemo, useRef, useState, type FC, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import ClipboardIcon from "../../../../assets/icons/ClipboardIcon";
import CodeIcon from "../../../../assets/icons/CodeIcon";
import RightArrowIcon from "../../../../assets/icons/RightArrow";
import { useAuthStore } from "../../../../hooks";
import { showToast } from "../../../../utils/toast/toasts";
import {
  listRegisteredSimulationTools,
  runLiveMcpSimulation,
  type McpExecutionResult,
  type RegisteredSimulationTool,
} from "../../../../adapters/mcp/mcpClient";
import type { ApiConnection } from "../../../../interfaces/auth/auth.interface";
import { MultipartRunFields } from "../../../components/api/MultipartRunFields";
import { isMultipartSimulationTool, validateMultipartRun } from "../../../../utils/mcp/multipartRun";
import styles from "../../../../styles/mcpSimulation.module.css";

export interface McpSimulationProps {
  context?: "onboarding" | "company";
  isEmbeddedInDashboard?: boolean;
}

interface SavedTool {
  id: string;
  name: string;
  toolName: string;
  method: string;
  bodyMode?: ApiConnection["bodyMode"];
  params: NonNullable<ApiConnection["params"]>;
  body?: unknown;
  descriptor?: RegisteredSimulationTool;
}

interface SimulationArgumentField {
  name: string;
  type: "string" | "number" | "boolean" | "object" | "array";
}

function inferSimulationType(value: unknown): SimulationArgumentField["type"] {
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") return "number";
  if (typeof value === "boolean") return "boolean";
  if (value && typeof value === "object") return "object";
  return "string";
}

function isPlainBodyObject(value: unknown): value is Record<string, unknown> {
  return Boolean(
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    !(typeof (value as { key?: unknown }).key === "string" && ("isDynamic" in (value as object) || "value" in (value as object) || "type" in (value as object))),
  );
}

function extractBodyFields(body: unknown, method: string): SimulationArgumentField[] {
  const out: SimulationArgumentField[] = [];
  const pushRow = (entry: Record<string, unknown>) => {
    if (entry.isDynamic === false) return;
    const rawKey = String(entry.inputName || entry.key || "").trim();
    if (!rawKey) return;
    const t = String(entry.type || "string").toLowerCase();
    const type: SimulationArgumentField["type"] =
      t === "number" || t === "boolean" || t === "object" || t === "array" ? t : "string";
    out.push({ name: rawKey, type });
  };

  if (Array.isArray(body)) {
    for (const item of body) {
      if (typeof item === "string" && item.trim().startsWith("{")) {
        try {
          const parsed = JSON.parse(item.trim());
          if (isPlainBodyObject(parsed)) {
            for (const [k, v] of Object.entries(parsed)) {
              if (k.trim()) out.push({ name: k.trim(), type: inferSimulationType(v) });
            }
          } else if (parsed && typeof parsed === "object") {
            pushRow(parsed as Record<string, unknown>);
          }
        } catch {
          // ignore malformed JSON
        }
      } else if (item && typeof item === "object") {
        if (isPlainBodyObject(item)) {
          for (const [k, v] of Object.entries(item)) {
            if (k.trim()) out.push({ name: k.trim(), type: inferSimulationType(v) });
          }
        } else {
          pushRow(item as Record<string, unknown>);
        }
      }
    }
    return out;
  }

  const upper = String(method || "GET").toUpperCase();
  if (!["POST", "PUT", "PATCH"].includes(upper)) return out;

  if (typeof body === "string" && body.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(body.trim());
      if (isPlainBodyObject(parsed)) {
        for (const [k, v] of Object.entries(parsed)) {
          if (k.trim()) out.push({ name: k.trim(), type: inferSimulationType(v) });
        }
      }
    } catch {
      // ignore malformed JSON
    }
  } else if (isPlainBodyObject(body)) {
    for (const [k, v] of Object.entries(body)) {
      if (k.trim()) out.push({ name: k.trim(), type: inferSimulationType(v) });
    }
  }
  return out;
}

function coerceSimulationArgValue(raw: string, type: SimulationArgumentField["type"]): unknown {
  const trimmed = raw.trim();
  if (type === "number") {
    const num = Number(trimmed);
    return Number.isFinite(num) && trimmed !== "" ? num : raw;
  }
  if (type === "boolean") {
    if (trimmed.toLowerCase() === "true") return true;
    if (trimmed.toLowerCase() === "false") return false;
    return raw;
  }
  if (type === "array") {
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // fall through to comma-split
      }
    }
    return trimmed ? trimmed.split(",").map((s) => s.trim()).filter(Boolean) : [];
  }
  if (type === "object" && trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch {
      // fall through
    }
  }
  return raw;
}

const noTool: SavedTool = { id: "none", name: "No registered tools", toolName: "", method: "", params: [] };

const McpSimulation: FC<McpSimulationProps> = (props) => {
  const { apisList, user } = useAuthStore();
  return <SavedToolPicker key={JSON.stringify([user?.id, user?.updatedAt])} {...props} companyId={user?.id}
    expectedUpdatedAt={user?.updatedAt} apisList={apisList} />;
};

function SavedToolPicker({ apisList, companyId, expectedUpdatedAt, ...props }: McpSimulationProps & { apisList: ApiConnection[]; companyId?: string; expectedUpdatedAt?: string }) {
  const [selectedId, setSelectedId] = useState("");
  const [registered, setRegistered] = useState<RegisteredSimulationTool[] | null>(null);
  const [discoveryFailed, setDiscoveryFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const needsDiscovery = apisList.some((api) => api.bodyMode === "multipart");
  useEffect(() => {
    if (!needsDiscovery || !companyId || !expectedUpdatedAt) return;
    let active = true;
    listRegisteredSimulationTools(companyId, expectedUpdatedAt).then(
      (tools) => { if (active) setRegistered(tools); },
      () => { if (active) setDiscoveryFailed(true); },
    );
    return () => { active = false; };
  }, [companyId, expectedUpdatedAt, needsDiscovery, refresh]);

  const tools = useMemo(() => {
    const used = new Set<string>();
    return apisList.map((api, index): SavedTool => {
      const base = (api.mcpToolName || api.apiName || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || `api_${index + 1}`;
      let name = base;
      for (let suffix = 2; used.has(name); suffix++) name = `${base}_${suffix}`;
      used.add(name);
      const matches = api.bodyMode === "multipart" && api.id ? registered?.filter((tool) =>
        isMultipartSimulationTool(tool) && tool._meta?.["softtech/apiId"] === api.id,
      ) : undefined;
      const descriptor = matches?.length === 1 ? matches[0] : undefined;
      return {
        id: api.id || `tool-${index}`, name: api.apiName || `API Tool #${index + 1}`,
        toolName: descriptor?.name ?? name, method: api.apiMethod, bodyMode: api.bodyMode,
        params: api.params ?? [], body: (api as { body?: unknown; apiRequestBody?: unknown }).body ?? (api as { apiRequestBody?: unknown }).apiRequestBody, descriptor,
      };
    });
  }, [apisList, registered]);
  const currentTool = tools.find((tool) => tool.id === selectedId) ?? tools[0] ?? noTool;
  const retryDiscovery = () => { setRegistered(null); setDiscoveryFailed(false); setRefresh((n) => n + 1); };
  return <SimulationRun key={JSON.stringify([currentTool.id, currentTool.toolName, currentTool.bodyMode, !!currentTool.descriptor])}
    {...props} tools={tools} currentTool={currentTool} changeTool={setSelectedId}
    loadingTools={Boolean(companyId && expectedUpdatedAt && registered === null && !discoveryFailed)} retryDiscovery={retryDiscovery} />;
}

function SimulationRun({
  context = "onboarding", isEmbeddedInDashboard = false, tools, currentTool, changeTool, loadingTools, retryDiscovery,
}: McpSimulationProps & {
  tools: SavedTool[]; currentTool: SavedTool; changeTool: (id: string) => void; loadingTools: boolean; retryDiscovery: () => void;
}) {
  const navigate = useNavigate();
  const { user, completeDashboardStep, isCompletingDashboardStep } = useAuthStore();
  const [prompt, setPrompt] = useState("");
  const jsonArgumentFields = useMemo(() => {
    const seen = new Set<string>();
    const fields: SimulationArgumentField[] = [];
    for (const p of currentTool.params) {
      if (!p?.key || p.isDynamic === false) continue;
      const name = String(p.inputName || p.key).trim();
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      const t = String(p.type || "string").toLowerCase();
      fields.push({
        name,
        type: t === "number" || t === "boolean" || t === "object" || t === "array" ? t : "string",
      });
    }
    for (const b of extractBodyFields(currentTool.body, currentTool.method)) {
      if (seen.has(b.name.toLowerCase())) continue;
      seen.add(b.name.toLowerCase());
      fields.push(b);
    }
    return fields;
  }, [currentTool.params, currentTool.body, currentTool.method]);
  const [args, setArgs] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<ReadonlyMap<string, File>>(() => new Map());
  const [pickerGeneration, resetPicker] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [fieldError, setFieldError] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<McpExecutionResult | null>(null);
  const [copied, setCopied] = useState(false);
  const inFlight = useRef<AbortController | null>(null);
  useEffect(() => () => inFlight.current?.abort(), []);
  const multipart = currentTool.bodyMode === "multipart";
  const needsConfirmation = multipart || (!!currentTool.method && currentTool.method !== "GET");
  const invalidate = () => { setConfirmed(false); setFieldError(""); setResult(null); setCopied(false); };

  const run = async (signal?: AbortSignal) => {
    if (!currentTool.toolName) return showToast("Register an API tool before running a simulation.", "warning");
    if (currentTool.bodyMode !== "multipart" && !prompt.trim()) return showToast("Enter the request you want to test.", "warning");
    setIsRunning(true);
    setResult(null);
    try {
      const typedArgs: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(args)) {
        const field = jsonArgumentFields.find((f) => f.name === key);
        typedArgs[key] = field ? coerceSimulationArgValue(val, field.type) : val;
      }
      const response = await runLiveMcpSimulation({ companyId: user?.id, toolName: currentTool.toolName, prompt, args: multipart ? args : typedArgs,
        ...(currentTool.bodyMode === "multipart" && { files, expectedUpdatedAt: user?.updatedAt }),
      });
      if (signal?.aborted) return;
      setResult(response);
      showToast(response.success ? "Simulation completed." : response.error || "Simulation failed.", response.success ? "success" : "warning");
    } catch {
      if (!signal?.aborted) showToast("The simulation outcome was not confirmed. Check the destination before sending it again.", "error");
    } finally {
      if (!signal?.aborted) setIsRunning(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current || !user?.id || !currentTool.toolName) return;
    if (!multipart && !prompt.trim()) { setFieldError("Enter the request you want to test."); return; }
    if (multipart) {
      if (!currentTool.descriptor) { setFieldError("Verify the registered tool before running it."); return; }
      const error = validateMultipartRun(currentTool.descriptor, args, files);
      if (error) { setFieldError(error); return; }
    }
    if (needsConfirmation && !confirmed) { setFieldError("Confirm the named action before sending this request."); return; }
    const lifetime = new AbortController();
    inFlight.current = lifetime;
    setConfirmed(false);
    setFieldError("");
    try {
      await run(lifetime.signal);
    } finally {
      inFlight.current = null;
      if (multipart && !lifetime.signal.aborted) {
        setFiles(new Map());
        resetPicker((generation) => generation + 1);
      }
    }
  };

  const copyAnswer = async () => {
    if (!result?.answer) return;
    await navigator.clipboard.writeText(result.answer);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const complete = async () => {
    if (context !== "onboarding" || !result?.success) return;
    try {
      await completeDashboardStep(1);
      navigate({ to: isEmbeddedInDashboard ? "/onboarding_dashboard/plans" : "/plans" });
    } catch (error: any) {
      showToast(error?.message || "Could not complete this step.", "error");
    }
  };

  const status = isRunning
    ? "Running tool call"
    : multipart && !currentTool.descriptor ? loadingTools ? "Checking tool fields" : "Tool fields unavailable"
    : result
      ? result.success ? "Last call succeeded" : "Last call needs attention"
      : tools.length ? "Ready to test" : "No tools available";
  const statusState = isRunning ? "running" : result ? (result.success ? "success" : "error") : "idle";

  return (
    <section className={`${styles.page} ${isEmbeddedInDashboard ? styles.embedded : ""}`}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>MCP simulation</h1>
          <p className={styles.subtitle}>
            Run a real call through a registered tool, then inspect the processed answer below.
          </p>
        </div>
        <span className={styles.status} data-state={statusState} role="status">
          {status}
        </span>
      </header>

      <div className={styles.workspace}>
        <form className={styles.panel} onSubmit={submit} aria-labelledby="simulation-request-title">
          <div className={styles.panelHeader}>
            <h2 id="simulation-request-title" className={styles.panelTitle}>Request setup</h2>
            <span className={styles.panelNote}>Live MCP call</span>
          </div>
          <div className={styles.config}>
            <div className={styles.section}>
              <label className={styles.label} htmlFor="mcp-tool">Registered tool</label>
              <select
                id="mcp-tool"
                className={styles.select}
                value={currentTool.id}
                disabled={isRunning || !tools.length}
                onChange={(event) => changeTool(event.target.value)}
              >
                {(tools.length ? tools : [noTool]).map((tool) => (
                  <option key={tool.id} value={tool.id}>{tool.name}{tool.method && ` · ${tool.method}`}</option>
                ))}
              </select>
              {currentTool.toolName ? (
                <div className={styles.meta}>
                  <span className={styles.method}>{currentTool.method}</span>
                  <code className={styles.toolName}>{currentTool.toolName}</code>
                </div>
              ) : (
                <p className={styles.hint}>Register an API tool before running a simulation.</p>
              )}
            </div>

            {multipart && (
              <div className={styles.section}>
                {currentTool.descriptor ? (
                  <MultipartRunFields key={pickerGeneration} tool={currentTool.descriptor} args={args} files={files} disabled={isRunning}
                    onArgsChange={(next) => { invalidate(); setArgs(next); }}
                    onFilesChange={(next) => { invalidate(); setFiles(next); }} />
                ) : loadingTools ? <p role="status">Checking the saved tool’s inputs…</p> : (
                  <>
                    <p role="alert" className={styles.fieldError}>The saved upload fields could not be verified. No files can be sent.</p>
                    <button type="button" className={styles.copy} onClick={retryDiscovery}>Reload tool fields</button>
                  </>
                )}
              </div>
            )}

            {!multipart && jsonArgumentFields.length > 0 && (
              <div className={styles.section}>
                <h3 className={styles.label}>Tool arguments</h3>
                <div className={styles.paramGrid}>
                  {jsonArgumentFields.map(({ name, type }) => (
                    <label key={name}>
                      <span className={styles.label}>{name}</span>
                      <input
                        className={styles.input}
                        value={args[name] ?? ""}
                        placeholder={type === "array" ? "Comma-separated or JSON array" : type === "object" ? "JSON object" : ""}
                        disabled={isRunning}
                        onChange={(event) => {
                          const next = { ...args, [name]: event.target.value };
                          if (!event.target.value) delete next[name];
                          invalidate(); setArgs(next);
                        }}
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className={styles.section}>
              <label className={styles.label} htmlFor="simulation-prompt">{multipart ? "User request (optional)" : "User request"}</label>
              <textarea
                id="simulation-prompt"
                className={`${styles.input} ${styles.prompt}`}
                rows={4}
                value={prompt}
                required={!multipart}
                disabled={isRunning}
                onChange={(event) => { invalidate(); setPrompt(event.target.value); }}
                placeholder={multipart ? "Describe the action you want to run" : "For example: Find open tickets assigned to me"}
              />
            </div>
            {needsConfirmation && (!multipart || currentTool.descriptor) && (
              <label className={styles.confirmation}>
                <input type="checkbox" required checked={confirmed} disabled={isRunning} onChange={(event) => setConfirmed(event.target.checked)} />
                <span>I confirm: run <strong>{currentTool.toolName}</strong> ({currentTool.method}) against the saved destination
                  {files.size ? ` with ${files.size} selected ${files.size === 1 ? "file" : "files"}` : ""}. This is a real action.</span>
              </label>
            )}
            {fieldError && <p role="alert" className={styles.fieldError}>{fieldError}</p>}
          </div>
          <div className={styles.requestActions}>
            <p className={styles.actionNote}>{multipart ? "Files are used only for this run. Nothing is sent until you confirm." : "The tool result is processed server-side."}</p>
            <button
              className={styles.button}
              type="submit"
              disabled={isRunning || !user?.id || !currentTool.toolName || (multipart && !currentTool.descriptor) || (needsConfirmation && !confirmed)}
            >
              <span className={styles.icon} aria-hidden="true">
                <CodeIcon size={16} color="currentColor" />
              </span>
              {isRunning ? "Running tool…" : "Run simulation"}
            </button>
          </div>
        </form>

        <section className={styles.panel} aria-labelledby="simulation-answer-title" aria-busy={isRunning}>
          <div className={styles.answerHeader}>
            <div>
              <h2 id="simulation-answer-title" className={styles.panelTitle}>Processed answer</h2>
              <p className={styles.answerDescription}>
                  {multipart ? "The destination’s status, without file contents or a model summary." : "The conversational result, without raw MCP payloads or credentials."}
              </p>
            </div>
            <button className={styles.copy} type="button" onClick={copyAnswer} disabled={!result?.answer}>
              <span className={styles.icon} aria-hidden="true">
                <ClipboardIcon size={15} color="currentColor" />
              </span>
              {copied ? "Copied" : "Copy answer"}
            </button>
          </div>
          <dl className={styles.summaryGrid}>
            <div className={styles.summary}>
              <dt>Tool</dt>
              <dd className={styles.toolValue}>{result?.toolName || currentTool.toolName || "—"}</dd>
            </div>
            <div className={styles.summary}>
              <dt>Latency</dt>
              <dd>{result ? `${result.latencyMs} ms` : "—"}</dd>
            </div>
            <div className={styles.summary}>
              <dt>Records</dt>
              <dd>{result?.recordCount ?? "—"}</dd>
            </div>
            <div className={styles.summary}>
              <dt>Answer source</dt>
              <dd>{result ? (multipart ? "Tool receipt" : result.answerSource === "ai" ? "AI processed" : "Deterministic fallback") : "—"}</dd>
            </div>
          </dl>
          <div
            className={`${styles.answer} ${result && !result.success ? styles.answerError : ""}`}
            aria-live="polite"
          >
            {isRunning
              ? "The tool is running and the result is being processed…"
              : result?.answer || "Run a simulation to see the processed answer here."}
          </div>
        </section>
      </div>

      {context === "onboarding" && (
        <footer className={styles.footer}>
          <p className={styles.actionNote}>
            Complete a successful simulation to continue to plan selection.
          </p>
          <button
            className={styles.button}
            type="button"
            onClick={complete}
            disabled={!result?.success || isCompletingDashboardStep}
          >
            {isCompletingDashboardStep ? "Saving progress…" : "Complete Step"}
            <span className={styles.icon} aria-hidden="true">
              <RightArrowIcon size={16} color="currentColor" />
            </span>
          </button>
        </footer>
      )}
    </section>
  );
};

export default McpSimulation;
