import viewStyles from "../../../styles/SimulatedWidgetPreview.presentation.module.css";
import React, { FC } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useThemeStore } from "../../../hooks";
import { useCssVariables } from "../../../hooks/useCssVariables";
import { LayoutGridIcon } from "../../../assets/icons";
import { SimulatedWidgetPreviewProps } from "../../../interfaces/common/simulatedWidgetPreview.interface";
import styles from "../../../styles/simulatedwidgetpreview.module.css";

export const SimulatedWidgetPreview: FC<SimulatedWidgetPreviewProps> = ({
  activeAudience = "customer",
  accentColor,
}) => {
  const { colors } = useThemeStore();

  const hexToRgba = (hex: string, alpha: number) => {
    let c = hex.replace("#", "");
    if (c.length === 3)
      c = c
        .split("")
        .map((x) => x + x)
        .join("");
    const parsed = parseInt(c, 16);
    const num = isNaN(parsed)
      ? parseInt(colors.SwatchIndigo.replace("#", ""), 16)
      : parsed;
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };

  const primaryAccent =
    accentColor || colors.SwatchIndigo || colors.BrandIndigo;
  const bgAccentSoft = hexToRgba(primaryAccent, 0.12);
  const borderAccentSoft = hexToRgba(primaryAccent, 0.3);
  const themeRef = useCssVariables<HTMLDivElement>({
    "--preview-accent": primaryAccent,
    "--preview-accent-soft": bgAccentSoft,
    "--preview-accent-border": borderAccentSoft,
    "--preview-accent-card-shadow": hexToRgba(primaryAccent, 0.15),
    "--preview-accent-button-shadow": hexToRgba(primaryAccent, 0.35),
  });

  return (
    <div
      className={[styles.container, viewStyles.surface1].filter(Boolean).join(" ")}
      ref={themeRef}
    >
      {/* ChatGPT Header Simulation */}
      <div
        className={[styles.header, viewStyles.element2].filter(Boolean).join(" ")}

      >
        <div className={styles.headerLeft}>
          <div className={`${styles.pulseDot} ${viewStyles.pulseDot}`} />
          <span
            className={[styles.headerTitle, viewStyles.text3].filter(Boolean).join(" ")}

          >
            ChatGPT MCP Widget Simulation
          </span>
        </div>
        <div
          className={`${styles.audienceBadge} ${viewStyles.audienceBadge}`}
        >
          {activeAudience === "customer" ? "Customer View" : "Admin View"}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {activeAudience === "customer" ? (
          <motion.div
            key="sim-customer"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25 }}
            className={viewStyles.layout4}
          >
            {/* User Prompt Simulation */}
            <div
              className={[styles.promptBubble, viewStyles.text5].filter(Boolean).join(" ")}

            >
              Show featured choices with active discounts.
            </div>

            {/* AI Response Widget Container */}
            <div
              className={[styles.widgetCard, viewStyles.surface6].filter(Boolean).join(" ")}
            >
              <div className={styles.cardHeader}>
                <div>
                  <div
                    className={viewStyles.layout7}
                  >
                    <LayoutGridIcon size={14} color="currentColor" className={viewStyles.accentText} />
                    <h4
                      className={[styles.cardTitle, viewStyles.heading8].filter(Boolean).join(" ")}

                    >
                      Premium Subscription Plan
                    </h4>
                  </div>
                  <p
                    className={[styles.cardSub, viewStyles.paragraph9].filter(Boolean).join(" ")}

                  >
                    Unlimited API calls & priority support
                  </p>
                </div>
                <span
                  className={`${styles.priceTag} ${viewStyles.accentText}`}
                >
                  $49/mo
                </span>
              </div>

              {/* Action Buttons styled with Brand Accent */}
              <div className={styles.actionRow}>
                <button
                  type="button"
                  className={[styles.btnPrimary, viewStyles.button10].filter(Boolean).join(" ")}
                >
                  Upgrade Now
                </button>
                <button
                  type="button"
                  className={[styles.btnSecondary, viewStyles.button11].filter(Boolean).join(" ")}

                >
                  View Details
                </button>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="sim-admin"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25 }}
            className={viewStyles.layout12}
          >
            {/* Admin Prompt Simulation */}
            <div
              className={[styles.promptBubble, viewStyles.text13].filter(Boolean).join(" ")}

            >
              Show platform telemetry metrics, recent orders, and administrative
              actions.
            </div>

            {/* Admin Dashboard Container */}
            <div
              className={[styles.widgetCard, viewStyles.surface14].filter(Boolean).join(" ")}
            >
              {/* Telemetry Metrics Grid */}
              <div className={styles.metricsGrid}>
                {[
                  { label: "Active Revenue", val: "$48,250", change: "+14%" },
                  { label: "API Requests", val: "142.8k", change: "+8%" },
                  { label: "System Health", val: "99.98%", change: "Optimal" },
                ].map((metric, idx) => (
                  <div
                    key={idx}
                    className={[styles.metricCard, viewStyles.surface15].filter(Boolean).join(" ")}

                  >
                    <div
                      className={[styles.metricLabel, viewStyles.text16].filter(Boolean).join(" ")}

                    >
                      {metric.label}
                    </div>
                    <div
                      className={`${styles.metricVal} ${viewStyles.accentText}`}
                    >
                      {metric.val}
                    </div>
                    <div
                      className={[styles.metricChange, viewStyles.text17].filter(Boolean).join(" ")}

                    >
                      {metric.change}
                    </div>
                  </div>
                ))}
              </div>

              {/* Data Table */}
              <div
                className={[styles.tableWrapper, viewStyles.surface18].filter(Boolean).join(" ")}

              >
                <div
                  className={[styles.tableHeader, viewStyles.text19].filter(Boolean).join(" ")}

                >
                  <span>Transaction ID</span>
                  <span>Amount</span>
                  <span>Status</span>
                </div>
                {[
                  {
                    id: "TX-90412 (John D.)",
                    amt: "$240.00",
                    status: "Completed",
                  },
                  {
                    id: "TX-90413 (Sarah M.)",
                    amt: "$1,120.00",
                    status: "Processing",
                  },
                ].map((row, idx) => (
                  <div
                    key={idx}
                    className={[styles.tableRow, viewStyles.text20].filter(Boolean).join(" ")}

                  >
                    <span
                      className={viewStyles.text21}
                    >
                      {row.id}
                    </span>
                    <span>{row.amt}</span>
                    <span className={viewStyles.element22}>
                      {row.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
