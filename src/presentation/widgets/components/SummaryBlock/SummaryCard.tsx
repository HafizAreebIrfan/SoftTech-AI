import React from "react";
import { renderImage } from "../../helper/RenderImage";
import styles from "../../../../styles/summaryblock.module.css";
import type { SummaryCardProps } from "../../../../interfaces/mcp/summarycard.interface";
import TrendingUpIcon from "../../../../assets/icons/TrendingUpIcon";
import TrendingDownIcon from "../../../../assets/icons/TrendingDownIcon";
import { BarChartIcon } from "../../../../assets/icons/WorkspaceIcons";
import { CalendarIcon, CarIcon, DollarSignIcon, UsersIcon } from "../../../../assets/icons/WidgetIcons";

export const SummaryCard: React.FC<SummaryCardProps> = ({ metric }) => {
  const labelLower = (metric.label || "").toLowerCase();

  const renderIconBadge = () => {
    if (metric.assetUrl) {
      return (
        <div className={styles.assetWrapper}>
          {renderImage(metric.assetUrl, metric.label)}
        </div>
      );
    }

    if (/user|customer|member|account|client/.test(labelLower)) {
      return <div className={styles.iconBoxBlue}><UsersIcon size={20} /></div>;
    }
    if (/car|vehicle|fleet|auto|truck/.test(labelLower)) {
      return <div className={styles.iconBoxGreen}><CarIcon size={20} /></div>;
    }
    if (/booking|reservation|rental|\border\b|active/.test(labelLower)) {
      return <div className={styles.iconBoxOrange}><CalendarIcon size={20} /></div>;
    }
    if (/revenue|spent|price|sales|cost|total|amount|earnings|profit/.test(labelLower)) {
      return <div className={styles.iconBoxPurple}><DollarSignIcon size={20} /></div>;
    }

    return <div className={styles.iconBoxSlate}><BarChartIcon size={20} /></div>;
  };

  return (
    <div
      className={styles.summaryCard}
      role="region"
      aria-label={metric.label}
    >
      <div className={styles.cardHeader}>
        <span className={styles.label}>{metric.label}</span>
        {renderIconBadge()}
      </div>

      <div className={styles.cardBody}>
        <strong className={styles.value}>{metric.formattedValue}</strong>

        {metric.change !== undefined && metric.change !== null && (
          <span
            className={`${styles.trendBadge} ${
              metric.trend === "up"
                ? styles.trendUp
                : metric.trend === "down"
                ? styles.trendDown
                : styles.trendNeutral
            }`}
          >
            {metric.trend === "up" ? <TrendingUpIcon size={12} role="img" aria-label="Increasing" /> : metric.trend === "down" ? <TrendingDownIcon size={12} role="img" aria-label="Decreasing" /> : null}
            {metric.change}
          </span>
        )}
      </div>

      {metric.supportingText && (
        <div className={styles.supportingText}>{metric.supportingText}</div>
      )}
    </div>
  );
};
