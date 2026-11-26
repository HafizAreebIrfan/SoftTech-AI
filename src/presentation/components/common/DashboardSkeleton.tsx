import styles from "../../../styles/dashboardSkeleton.module.css";
import type { DashboardSkeletonProps } from "../../../interfaces/common/dashboardSkeleton.interface";

export function DashboardSkeleton({ variant = "overview", label = "Loading dashboard data" }: DashboardSkeletonProps) {
  return <section className={styles.skeleton} role="status" aria-label={label} aria-busy="true">
    <span className={styles.visuallyHidden}>{label}</span>
    <div aria-hidden="true" className={styles.content}>
      {variant !== "chart" && <div className={styles.heading}><span className={`${styles.line} ${styles.title}`} /><span className={`${styles.line} ${styles.subtitle}`} /></div>}
      {variant === "overview" && <div className={styles.metrics}>{Array.from({ length: 4 }, (_, index) => <div className={styles.metric} key={index}><span className={`${styles.line} ${styles.short}`} /><span className={`${styles.line} ${styles.value}`} /><span className={styles.line} /></div>)}</div>}
      {variant === "chart" ? <div className={`${styles.line} ${styles.chart}`} /> : variant === "detail" ? <div className={styles.panel}>{Array.from({ length: 5 }, (_, index) => <div className={styles.row} key={index}><span className={`${styles.line} ${styles.short}`} /><span className={`${styles.line} ${styles.wide}`} /></div>)}</div> : <div className={styles.panel}><div className={styles.tableHeading}><span className={`${styles.line} ${styles.short}`} /><span className={`${styles.line} ${styles.short}`} /></div>{Array.from({ length: 4 }, (_, index) => <div className={styles.row} key={index}><span className={`${styles.line} ${styles.wide}`} /><span className={styles.line} /><span className={`${styles.line} ${styles.short}`} /></div>)}</div>}
    </div>
  </section>;
}
