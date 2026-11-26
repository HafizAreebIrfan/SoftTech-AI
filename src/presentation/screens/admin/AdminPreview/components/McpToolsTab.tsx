import { SlidersIcon } from "../../../../../assets/icons";
import indicators from "../../../../../styles/adminIndicators.module.css";
import viewStyles from "../../../../../styles/McpToolsTab.presentation.module.css";
import React from "react";
import styles from "../../../../../styles/adminpreview.module.css";
import { useThemeStore } from "../../../../../hooks/usetheme";
import { McpTool } from "../types";

interface McpToolsTabProps {
  toolSearchQuery: string;
  setToolSearchQuery: (q: string) => void;
  toggleToolEnabled: (id: string) => void;
  filteredTools: McpTool[];
}

const McpToolsTab: React.FC<McpToolsTabProps> = ({
  toolSearchQuery,
  setToolSearchQuery,
  toggleToolEnabled,
  filteredTools
}) => {
  const { colors, isDark } = useThemeStore();

  return (
    <>
      <div className={styles.sectionCard}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}><SlidersIcon size={18} /> Model Context Protocol (MCP) Tool Specifications</h2>
          <p className={viewStyles.paragraph1} >
            AI Agents will call these tools to interact with your registered company APIs dynamically.
          </p>
        </div>

        {/* Filter Search */}
        <div className={styles.formGroup}>
          <input
            type="text"
            className={[styles.formInput, viewStyles.text4, (isDark ? viewStyles.surface2 : viewStyles.surface3)].filter(Boolean).join(" ")}

            placeholder="Search Tool Name or Schema descriptions..."
            value={toolSearchQuery}
            onChange={(e) => setToolSearchQuery(e.target.value)}
          />
        </div>

        {/* Tools list */}
        <div className={viewStyles.layout5} >
          {filteredTools.map(tool => (
            <div
              className={[styles.sectionCard, viewStyles.surface6].filter(Boolean).join(" ")}

              key={tool.id}
            >
              <div className={viewStyles.layout7} >
                <div>
                  <span
                    className={viewStyles.text8}
                  >
                    {tool.name}
                  </span>
                  <p className={viewStyles.paragraph9} >
                    {tool.desc}
                  </p>
                </div>

                {/* Toggle Tool Switch */}
                <div className={viewStyles.layout10} >
                  <label className={styles.toggleContainer}>
                    <input
                      type="checkbox"
                      className={styles.toggleInput}
                      checked={tool.enabled}
                      onChange={() => toggleToolEnabled(tool.id)}
                    />
                    <span className={styles.toggleSlider} />
                  </label>
                  <span
                    className={[viewStyles.element13, (tool.enabled ? viewStyles.text11 : viewStyles.text12)].filter(Boolean).join(" ")}
                  >
                    {tool.enabled ? "Enabled" : "Disabled"}
                  </span>
                </div>
              </div>

              {/* Input Schema Parameters */}
              <div
                className={[viewStyles.element16, (isDark ? viewStyles.surface14 : viewStyles.surface15)].filter(Boolean).join(" ")}
              >
                <span
                  className={viewStyles.text17}
                >
                  Input Argument Schema
                </span>
                <div className={viewStyles.layout18} >
                  {tool.params.map(param => (
                    <div
                      className={`${viewStyles.layout19} ${indicators.dashedBottom}`}
                      key={param.name}
                    >
                      <span className={viewStyles.text20} >
                        {param.name}
                        {param.required && <span className={viewStyles.text21} > *</span>}
                      </span>
                      <span className={viewStyles.text22} >
                        ({param.type}) - {param.desc}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};

export default McpToolsTab;
