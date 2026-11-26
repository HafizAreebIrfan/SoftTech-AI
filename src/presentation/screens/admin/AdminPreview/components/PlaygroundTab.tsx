import { CodeIcon } from "../../../../../assets/icons";
import indicators from "../../../../../styles/adminIndicators.module.css";
import viewStyles from "../../../../../styles/PlaygroundTab.presentation.module.css";
import React from "react";
import styles from "../../../../../styles/adminpreview.module.css";
import { useThemeStore } from "../../../../../hooks/usetheme";
import { McpTool, TerminalLog } from "../types";

interface PlaygroundTabProps {
  mcpTools: McpTool[];
  selectedToolId: string;
  setSelectedToolId: (id: string) => void;
  playgroundLogs: TerminalLog[];
  playgroundInputs: Record<string, string>;
  setPlaygroundInputs: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  isRunningTest: boolean;
  handleRunTest: () => void;
  testResult: any;
}

const PlaygroundTab: React.FC<PlaygroundTabProps> = ({
  mcpTools,
  selectedToolId,
  setSelectedToolId,
  playgroundLogs,
  playgroundInputs,
  setPlaygroundInputs,
  isRunningTest,
  handleRunTest,
  testResult
}) => {
  const { colors, isDark } = useThemeStore();

  const activeTool = mcpTools.find(t => t.id === selectedToolId);

  // Dynamic visual helper colors from theme
  const emeraldBadgeStyle = {
    backgroundColor: isDark ? "rgba(5, 150, 105, 0.15)" : "rgba(5, 150, 105, 0.1)",
    color: colors.BrandEmerald,
    borderColor: isDark ? "rgba(5, 150, 105, 0.3)" : "rgba(5, 150, 105, 0.2)",
    borderStyle: "solid" as const,
    borderWidth: "1px"
  };

  return (
    <>
      <div className={styles.sectionCard}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}><CodeIcon size={18} /> MCP Interaction & Testing Playground</h2>
          <p className={viewStyles.paragraph1} >
            Execute tools inside a simulated sandboxed run window to inspect request execution, performance, and UI outcomes.
          </p>
        </div>

        <div className={styles.splitscreen}>
          {/* LEFT SPLIT: PARAMETERS CONTROL */}
          <div className={viewStyles.layout2} >
            <div className={styles.formGroup}>
              <label className={[styles.formLabel, viewStyles.text3].filter(Boolean).join(" ")} >Select Tool to Test</label>
              <select
                className={[styles.formSelect, viewStyles.text6, (isDark ? viewStyles.surface4 : viewStyles.surface5)].filter(Boolean).join(" ")}

                value={selectedToolId}
                onChange={(e) => {
                  setSelectedToolId(e.target.value);
                  setPlaygroundInputs({});
                }}
              >
                <option value="">-- Choose Enabled Tool --</option>
                {mcpTools.filter(t => t.enabled).map(t => (
                  <option value={t.id} key={t.id}>{t.name}</option>
                ))}
              </select>
            </div>

            {/* Tool description & params */}
            {!activeTool ? (
              <div
                className={[viewStyles.text9, (isDark ? viewStyles.surface7 : viewStyles.surface8)].filter(Boolean).join(" ")}
              >
                Select an enabled tool from the dropdown above to configure parameters.
              </div>
            ) : (
              <div className={viewStyles.layout10} >
                <div
                  className={viewStyles.surface11}
                >
                  <h4 className={viewStyles.heading12} >
                    {activeTool.name}
                  </h4>
                  <p className={viewStyles.paragraph13} >
                    {activeTool.desc}
                  </p>
                </div>

                {/* Dynamically build form inputs for tool arguments */}
                <div className={viewStyles.layout14} >
                  <h5 className={viewStyles.heading15} >
                    Call Arguments
                  </h5>
                  {activeTool.params.map(param => (
                    <div className={styles.formGroup} key={param.name}>
                      <label className={[styles.formLabel, viewStyles.text16].filter(Boolean).join(" ")} >
                        {param.name} {param.required && <span className={viewStyles.text17} >*</span>}
                        <span className={viewStyles.text18} >
                          ({param.type}) - {param.desc}
                        </span>
                      </label>
                      <input
                        type={param.type === "number" ? "number" : "text"}
                        className={[styles.formInput, viewStyles.text21, (isDark ? viewStyles.surface19 : viewStyles.surface20)].filter(Boolean).join(" ")}

                        placeholder={param.type === "number" ? "e.g. 50" : "e.g. test-value"}
                        value={playgroundInputs[param.name] || ""}
                        onChange={(e) => setPlaygroundInputs(prev => ({
                          ...prev,
                          [param.name]: e.target.value
                        }))}
                        required={param.required}
                      />
                    </div>
                  ))}
                </div>

                <button
                  className={[styles.btnPrimary, viewStyles.button22].filter(Boolean).join(" ")}

                  disabled={isRunningTest}
                  onClick={handleRunTest}
                >
                  {isRunningTest ? "Running Test Simulation..." : "Execute Tool Call"}
                </button>
              </div>
            )}
          </div>

          {/* RIGHT SPLIT: CONSOLE LOGS & OUTPUT */}
          <div className={viewStyles.layout23} >
            <h5 className={viewStyles.heading24} >
              Playground Console Logs
            </h5>
            <div className={styles.terminalContainer}>
              {playgroundLogs.map((log, index) => (
                <div className={styles.terminalLog} key={index}>
                  <span className={styles.terminalTime}>[{log.time}]</span>
                  <span className={
                    log.type === "success" ? styles.terminalSuccess :
                    log.type === "warning" ? styles.terminalWarning :
                    log.type === "command" ? styles.terminalCommand :
                    styles.terminalInfo
                  }>
                    {log.text}
                  </span>
                </div>
              ))}
            </div>

            {/* VISUAL WIDGET PREVIEW RESULT */}
            {testResult && (
              <div
                className={[styles.sectionCard, viewStyles.surface25].filter(Boolean).join(" ")}

              >
                <span
                  className={viewStyles.text26}
                >
                  Dynamic Visual Widget Output
                </span>

                {/* 1. STOCK LEVEL WIDGET MOCK */}
                {testResult.type === "product_stock" && (
                  <div className={viewStyles.layout27} >
                    <div className={viewStyles.layout28} >
                      <div>
                        <h4 className={viewStyles.heading29} >{testResult.data.sku}</h4>
                        <span className={viewStyles.text30} >Warehouse: {testResult.data.warehouse}</span>
                      </div>
                      <span className={`${styles.badge} ${indicators.successBadge}`}>
                        {testResult.data.status}
                      </span>
                    </div>
                    <div className={viewStyles.layout31} >
                      <div className={viewStyles.element32} >
                        <span className={viewStyles.text33} >Stock Level</span>
                        <div className={viewStyles.text34} >
                          {testResult.data.stockLevel} pcs
                        </div>
                      </div>
                      <div className={viewStyles.element35} >
                        <span className={viewStyles.text36} >Pricing Tier</span>
                        <div className={viewStyles.text37} >
                          {testResult.data.price}
                        </div>
                      </div>
                    </div>
                    <div
                      className={[viewStyles.element40, (isDark ? viewStyles.surface38 : viewStyles.surface39)].filter(Boolean).join(" ")}
                    >
                      <meter className={indicators.meter} min={0} max={250} value={Math.max(0, Math.min(250, Number(testResult.data.stockLevel) || 0))} aria-label="Sample stock level" />
                    </div>
                    <span className={viewStyles.text42} >
                      Last Synced: {testResult.data.lastUpdated}
                    </span>
                  </div>
                )}

                {/* 2. TRANSACTION RECEIPT WIDGET MOCK */}
                {testResult.type === "payment" && (
                  <div
                    className={viewStyles.layout43}
                  >
                    <div
                      className={`${viewStyles.layout44} ${indicators.dashedBottom}`}
                    >
                      <span className={viewStyles.text45} >Receipt Info</span>
                      <span className={`${styles.badge} ${indicators.successBadge}`}>
                        {testResult.data.gatewayStatus}
                      </span>
                    </div>
                    <div className={viewStyles.layout46} >
                      <span className={viewStyles.text47} >Txn ID:</span>
                      <span className={viewStyles.text48} >
                        {testResult.data.transactionId}
                      </span>
                    </div>
                    <div className={viewStyles.layout49} >
                      <span className={viewStyles.text50} >Order Reference:</span>
                      <span className={viewStyles.text51} >{testResult.data.orderRef}</span>
                    </div>
                    <div className={viewStyles.layout52} >
                      <span className={viewStyles.text53} >Card Details:</span>
                      <span className={viewStyles.text54} >{testResult.data.brand}</span>
                    </div>
                    <div
                      className={`${viewStyles.layout55} ${indicators.dashedTop}`}
                    >
                      <span className={viewStyles.text56} >Total Charged:</span>
                      <span className={viewStyles.text57} >
                        {testResult.data.amountCharged}
                      </span>
                    </div>
                    <span className={viewStyles.text58} >
                      {testResult.data.timestamp}
                    </span>
                  </div>
                )}

                {/* 3. GENERIC DATA TABLE BLOCK */}
                {testResult.type === "generic" && (
                  <div className={viewStyles.element59} >
                    <table className={[styles.customTable, viewStyles.element60].filter(Boolean).join(" ")} >
                      <thead>
                        <tr>
                          <th className={viewStyles.text61} >Field Key</th>
                          <th className={viewStyles.text62} >Returned Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(testResult.data).map(([key, val]) => (
                          <tr key={key} className={viewStyles.element63} >
                            <td className={viewStyles.text64} >{key}</td>
                            <td className={viewStyles.text65} >
                              {typeof val === "object" ? JSON.stringify(val) : String(val)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default PlaygroundTab;
