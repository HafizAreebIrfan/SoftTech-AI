import React from "react";
import styles from "../../../../styles/aqiblock.module.css";
import { CircleIcon, LeafIcon } from "../../../../assets/icons/WidgetIcons";
import { readAirQuality, type Pollutant } from "./airQualityData";

export interface AQIBlockProps {
  title?: string;
  subtitle?: string;
  data?: unknown;
  records?: unknown[];
}

interface AQIConfig {
  label: string;
  description: string;
}

const AQI_LEVELS: Record<number, AQIConfig> = {
  1: {
    label: "Good",
    description: "Air quality is satisfactory and poses little or no risk.",
  },
  2: {
    label: "Fair",
    description: "Air quality is acceptable; very sensitive groups should take care.",
  },
  3: {
    label: "Moderate",
    description: "Sensitive groups may experience minor health effects.",
  },
  4: {
    label: "Poor",
    description: "Everyone may begin to experience minor respiratory effects.",
  },
  5: {
    label: "Very Poor",
    description: "Health alert: serious health effects for all populations.",
  },
};

const POLLUTANT_LABELS: Record<Pollutant, string> = {
  pm2_5: "PM₂.₅",
  pm10: "PM₁₀",
  o3: "Ozone (O₃)",
  no2: "Nitrogen dioxide (NO₂)",
  so2: "Sulfur dioxide (SO₂)",
  co: "Carbon monoxide (CO)",
  nh3: "Ammonia (NH₃)",
  no: "Nitric oxide (NO)",
};

export const AQIBlock: React.FC<AQIBlockProps> = ({
  title = "Air Quality Index",
  subtitle,
  data,
  records = [],
}) => {
  const reading = readAirQuality(data, records);
  const aqiIndex = reading?.index;
  const config = aqiIndex === undefined ? undefined : AQI_LEVELS[aqiIndex];
  const concentrations = reading?.concentrations ?? [];

  return (
    <section className={styles.container}>
      <div className={styles.heroCard}>
        {/* Header */}
        <div className={styles.headerRow}>
          <div className={styles.titleGroup}>
            <h3 className={styles.title}>
              {title === "Get AQI" ? "Air Quality Index" : title}
            </h3>
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </div>
          <LeafIcon size={32} className={styles.headerIcon} />
        </div>

        {config && aqiIndex !== undefined ? (
          <div className={styles.gaugeSection}>
            <div className={`${styles.aqiBadge} ${styles[`aqiBadge${aqiIndex}`]}`}>
              <span className={styles.aqiNumber}>{aqiIndex}</span>
              <span className={styles.aqiLabelSmall}>AQI</span>
            </div>
            <div className={styles.statusInfo}>
              <div className={`${styles.statusName} ${styles[`statusName${aqiIndex}`]}`}>
                <CircleIcon size={18} /> {config.label}
              </div>
              <p className={styles.statusDescription}>{config.description}</p>
            </div>
          </div>
        ) : (
          <p className={styles.statusDescription}>{concentrations.length ? "The air quality index was not reported." : "No air quality measurements were returned."}</p>
        )}

        {concentrations.length > 0 && (
          <div className={styles.pollutantsSection}>
            <h4 className={styles.pollutantsTitle}>Pollutant Breakdown</h4>
            <div className={styles.pollutantsGrid}>
              {concentrations.map(({ key, value }) => (
                <div key={key} className={styles.pollutantChip}>
                  <span className={styles.pollutantName}>{POLLUTANT_LABELS[key]}</span>
                  <span className={styles.pollutantValue}>{value.toLocaleString(undefined, { maximumFractionDigits: 3 })}</span>
                  <span className={styles.pollutantUnit}>μg/m³</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
