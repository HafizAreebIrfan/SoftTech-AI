import type { BrandPanelProps } from "../../../interfaces/common/brandPanel.interface";
import styles from "../../../styles/brandPanel.module.css";

export function BrandPanel({ children, className = "" }: BrandPanelProps) {
  return <div data-brand-panel className={`${styles.panel} ${className}`}>{children}</div>;
}
