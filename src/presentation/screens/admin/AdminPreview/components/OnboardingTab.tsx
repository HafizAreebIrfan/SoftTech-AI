import { BuildingIcon, ClipboardIcon } from "../../../../../assets/icons";
import indicators from "../../../../../styles/adminIndicators.module.css";
import viewStyles from "../../../../../styles/OnboardingTab.presentation.module.css";
import React from "react";
import styles from "../../../../../styles/adminpreview.module.css";
import { useThemeStore } from "../../../../../hooks/usetheme";
import { OnboardingStep } from "../types";

interface OnboardingTabProps {
  onboardingSteps: OnboardingStep[];
  toggleOnboardingStep: (id: number) => void;
  apisCount: number;
  enabledToolsCount: number;
  totalToolsCount: number;
  activePlan: string;
  onboardingProgress: number;
}

const OnboardingTab: React.FC<OnboardingTabProps> = ({
  onboardingSteps,
  toggleOnboardingStep,
  apisCount,
  enabledToolsCount,
  totalToolsCount,
  activePlan,
  onboardingProgress
}) => {
  const { colors, isDark } = useThemeStore();

  // Dynamic styling mapping to global theme tokens
  const statusBadgeStyle = {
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
          <h2 className={styles.cardTitle}><BuildingIcon size={18} /> Acme Corp Workspace Overview</h2>
          <span className={`${styles.badge} ${indicators.successBadge}`}>
            Status: Active Developer
          </span>
        </div>

        {/* Metric Cards Row */}
        <div className={styles.metricRow}>
          <div className={styles.metricCard}>
            <span className={styles.metricValue}>{onboardingProgress}%</span>
            <span className={styles.metricLabel}>Onboarding Progress</span>
          </div>
          <div className={styles.metricCard}>
            <span className={styles.metricValue}>{apisCount}</span>
            <span className={styles.metricLabel}>Registered APIs</span>
          </div>
          <div className={styles.metricCard}>
            <span className={styles.metricValue}>
              {enabledToolsCount}/{totalToolsCount}
            </span>
            <span className={styles.metricLabel}>MCP Tools Enabled</span>
          </div>
          <div className={styles.metricCard}>
            <span
              className={[styles.metricValue, viewStyles.layout1].filter(Boolean).join(" ")}

            >
              {activePlan}
            </span>
            <span className={styles.metricLabel}>Subscription Plan</span>
          </div>
        </div>
      </div>

      {/* Onboarding Checklist */}
      <div className={styles.sectionCard}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}><ClipboardIcon size={18} /> Setup Checklist</h2>
          <p className={viewStyles.paragraph2} >
            Complete these tasks to activate live MCP integration.
          </p>
        </div>

        <div className={viewStyles.layout3} >
          {onboardingSteps.map(step => (
            <div className={styles.stepItem} key={step.id}>
              <input
                type="checkbox"
                className={styles.stepCheckbox}
                checked={step.completed}
                onChange={() => toggleOnboardingStep(step.id)}
              />
              <div className={styles.stepContent}>
                <span
                  className={[`${styles.stepTitle} ${step.completed ? styles.stepTitleCompleted : ""}`, (step.completed ? viewStyles.text4 : viewStyles.text5)].filter(Boolean).join(" ")}

                >
                  {step.title}
                </span>
                <span className={[styles.stepDesc, viewStyles.text6].filter(Boolean).join(" ")} >
                  {step.desc}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};

export default OnboardingTab;
