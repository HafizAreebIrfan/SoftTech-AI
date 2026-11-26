import { ActivityIcon, DatabaseIcon, ServerIcon } from "../../../../../assets/icons";
import { useAdminHealth } from "../../../../../hooks/useAdminData";
import { DashboardSkeleton } from "../../../../components/common/DashboardSkeleton";
import { AdminDataSeries } from "./AdminDataSeries";
import ui from "../../../../../styles/workspace.module.css";
import styles from "../../../../../styles/adminAnalytics.module.css";

export default function AnalyticsTab() {
  const query = useAdminHealth();
  const health = query.data;
  const memory = health?.heapUsed != null ? `${(health.heapUsed / 1024 / 1024).toFixed(1)} MB` : health?.heapUsedFormatted ?? "Not recorded";
  return <div className={`${ui.page} ${styles.page}`}>
    <header className={ui.pageHeader}><div><h1 className={ui.title}>Platform analytics</h1><p className={ui.description}>Database aggregates and the current backend process. These are not per-company usage measurements.</p></div><button type="button" className={ui.button} disabled={query.isFetching} onClick={() => void query.refetch()}>{query.isFetching ? "Refreshing…" : "Refresh process data"}</button></header>
    {query.isPending ? <DashboardSkeleton variant="overview" label="Loading process data" /> : query.isError ? <div className={styles.feedback} role="alert"><p className={ui.error}>Process data could not be loaded. Missing values are not estimated.</p><button type="button" className={ui.button} disabled={query.isFetching} onClick={() => void query.refetch()}>Retry process data</button></div> : !health ? <div className={ui.empty}><h2>No process data returned</h2><p>Process measurements are unavailable, not zero.</p></div> : <dl className={styles.metrics}>
      <div><dt><ActivityIcon size={16} aria-hidden="true" />Process requests</dt><dd>{health.requests?.toLocaleString() ?? "Not recorded"}</dd><span>Resets when the process restarts</span></div>
      <div><dt><ServerIcon size={16} aria-hidden="true" />Heap memory</dt><dd>{memory}</dd></div>
      <div><dt>Process uptime</dt><dd>{health.uptime !== null ? `${(health.uptime / 3600).toFixed(1)} hours` : "Not recorded"}</dd></div>
      <div><dt><DatabaseIcon size={16} aria-hidden="true" />Database connection</dt><dd>{health.databaseStatus ?? "Not recorded"}</dd></div>
    </dl>}
    <div className={ui.gridTwo}><section className={ui.panel}><div className={ui.panelHeader}><h2 className={ui.panelTitle}>Company registrations</h2></div><AdminDataSeries field="companyGrowthByYear" title="Registrations grouped by year" /></section><section className={ui.panel}><div className={ui.panelHeader}><h2 className={ui.panelTitle}>Recorded payment amounts</h2></div><AdminDataSeries field="revenueByYear" title="Recorded payment amounts grouped by year" /></section></div>
    <p className={ui.help}>Historical request volume and protocol success rates are not available from the current backend. No estimated health scores are displayed.</p>
  </div>;
}
