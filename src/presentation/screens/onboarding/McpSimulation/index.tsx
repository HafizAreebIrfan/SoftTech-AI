import { useMemo, useState, type FC } from "react";
import { useNavigate } from "@tanstack/react-router";
import ClipboardIcon from "../../../../assets/icons/ClipboardIcon";
import CodeIcon from "../../../../assets/icons/CodeIcon";
import RightArrowIcon from "../../../../assets/icons/RightArrow";
import { useAuthStore } from "../../../../hooks";
import { showToast } from "../../../../utils/toast/toasts";
import {
  runLiveMcpSimulation,
  type McpExecutionResult,
} from "../../../../adapters/mcp/mcpClient";
import styles from "../../../../styles/mcpSimulation.module.css";

export interface McpSimulationProps {
  context?: "onboarding" | "company";
  isEmbeddedInDashboard?: boolean;
}

const McpSimulation: FC<McpSimulationProps> = ({
  context = "onboarding",
  isEmbeddedInDashboard = false,
}) => {
  const navigate = useNavigate();
  const { apisList, user, completeDashboardStep, isCompletingDashboardStep } = useAuthStore();
  const tools = useMemo(() => apisList.map((api, index) => ({
    id: api.id || `tool-${index}`,
    name: api.apiName || `API Tool #${index + 1}`,
    toolName: api.mcpToolName || api.apiName?.toLowerCase().replace(/[^a-z0-9]+/g, "_") || `tool_${index + 1}`,
    method: api.apiMethod || "GET",
    params: api.params || [],
  })), [apisList]);
  const availableTools = tools.length ? tools : [{ id: "none", name: "No registered tools", toolName: "", method: "GET", params: [] }];
  const [selectedToolIndex, setSelectedToolIndex] = useState(0);
  const currentTool = availableTools[selectedToolIndex] || availableTools[0];
  const [prompt, setPrompt] = useState("");
  const [args, setArgs] = useState<Record<string, string>>({});
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<McpExecutionResult | null>(null);
  const [copied, setCopied] = useState(false);

  const changeTool = (index: number) => {
    const next = availableTools[index];
    setSelectedToolIndex(index);
    setResult(null);
    setArgs(Object.fromEntries((next.params || []).filter((entry: any) => entry?.key && entry.isDynamic !== false).map((entry: any) => [entry.key, String(entry.value || "")])));
  };

  const run = async () => {
    if (!currentTool.toolName) return showToast("Register an API tool before running a simulation.", "warning");
    if (!prompt.trim()) return showToast("Enter the request you want to test.", "warning");
    setIsRunning(true);
    setResult(null);
    try {
      const response = await runLiveMcpSimulation({ companyId: user?.id, toolName: currentTool.toolName, prompt, args });
      setResult(response);
      showToast(response.success ? "Simulation completed." : response.error || "Simulation failed.", response.success ? "success" : "warning");
    } catch (error: any) {
      showToast(error?.message || "Simulation failed.", "error");
    } finally {
      setIsRunning(false);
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
        <section className={styles.panel} aria-labelledby="simulation-request-title">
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
                value={selectedToolIndex}
                onChange={(event) => changeTool(Number(event.target.value))}
              >
                {availableTools.map((tool, index) => (
                  <option key={tool.id} value={index}>{tool.name} · {tool.method}</option>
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

            {Object.keys(args).length > 0 && (
              <div className={styles.section}>
                <h3 className={styles.label}>Tool arguments</h3>
                <div className={styles.paramGrid}>
                  {Object.keys(args).map((key) => (
                    <label key={key}>
                      <span className={styles.label}>{key}</span>
                      <input
                        className={styles.input}
                        value={args[key]}
                        onChange={(event) => setArgs((current) => ({ ...current, [key]: event.target.value }))}
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className={styles.section}>
              <label className={styles.label} htmlFor="simulation-prompt">User request</label>
              <textarea
                id="simulation-prompt"
                className={`${styles.input} ${styles.prompt}`}
                rows={4}
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                placeholder="For example: Find open tickets assigned to me"
              />
            </div>
          </div>
          <div className={styles.requestActions}>
            <p className={styles.actionNote}>The tool result is processed server-side.</p>
            <button
              className={styles.button}
              type="button"
              onClick={run}
              disabled={isRunning || !currentTool.toolName}
            >
              <span className={styles.icon} aria-hidden="true">
                <CodeIcon size={16} color="currentColor" />
              </span>
              {isRunning ? "Processing answer…" : "Run simulation"}
            </button>
          </div>
        </section>

        <section className={styles.panel} aria-labelledby="simulation-answer-title" aria-busy={isRunning}>
          <div className={styles.answerHeader}>
            <div>
              <h2 id="simulation-answer-title" className={styles.panelTitle}>Processed answer</h2>
              <p className={styles.answerDescription}>
                The conversational result, without raw MCP payloads or credentials.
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
              <dd>{result ? (result.answerSource === "ai" ? "AI processed" : "Deterministic fallback") : "—"}</dd>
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
