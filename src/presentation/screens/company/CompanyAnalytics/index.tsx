import { BarChartIcon as BarChart3, DatabaseIcon as Database, InfoIcon as Info } from "../../../../assets/icons";
import { useCompanySnapshot } from "../../../../hooks/useCompanySnapshot";
import { summarizeCompany } from "../../../../domain/company/companySnapshot";
import { CompanyDataState } from "../../../components/company/CompanyDataState";
import ui from "../../../../styles/workspace.module.css";
import styles from "../../../../styles/companyAnalytics.module.css";

function Distribution({ title, counts, total }: { title: string; counts: Record<string, number>; total: number }) {
  return <section className={ui.panel}><div className={ui.panelHeader}><h2 className={ui.panelTitle}>{title}</h2><span className={ui.badge}>{total} APIs</span></div><div className={styles.distribution}>
    {total === 0 ? <p className={ui.help}>No saved APIs to summarize.</p> : Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([name, count]) => <div className={styles.distributionRow} key={name}><div><span>{name}</span><strong>{count}<small>{Math.round(count / total * 100)}%</small></strong></div><meter min={0} max={total} value={count} aria-label={`${name}: ${count} of ${total} saved APIs`} /></div>)}
  </div></section>;
}

export default function CompanyAnalytics({ embedMode = false }: { embedMode?: boolean }) {
  const query = useCompanySnapshot();
  if (!query.data) return <CompanyDataState loading={query.isPending} error={query.error} onRetry={() => query.refetch()} />;
  const data = summarizeCompany(query.data.apis);
  return <div className={`${ui.page} ${!embedMode ? styles.standalone : ""}`}>
    <div className={ui.pageHeader}><div><h1 className={ui.title}>Configuration analytics</h1><p className={ui.description}>A view of the APIs saved for {query.data.companyName || "this workspace"}. Unsaved edits are not included.</p></div><span className={ui.badge}><Database size={13} />Saved company data</span></div>
    {query.isError && <p className={ui.error}>The latest refresh failed. These figures use the last successful server response.</p>}
    <dl className={styles.summary}><div><dt>Registered APIs</dt><dd>{data.total}</dd></div><div><dt>Widget coverage</dt><dd>{data.widgetCoverage === null ? "—" : `${data.widgetCoverage}%`}</dd><span>{data.widgets} widget-enabled APIs</span></div><div><dt>Maps enabled</dt><dd>{data.maps}</dd><span>With widget rendering enabled</span></div><div><dt>Authentication configured</dt><dd>{data.authConfigured}</dd><span>Not a credential validation result</span></div></dl>
    <div className={ui.gridTwo}><Distribution title="HTTP methods" counts={data.methods} total={data.total} /><Distribution title="Authentication configuration" counts={data.authentication} total={data.total} /></div>
    <section className={styles.telemetry}><BarChart3 size={24} /><div><h2>Traffic analytics are not available</h2><p>The current backend does not collect company-level request history, response-time trends or error rates. No sample charts or estimated figures are shown here.</p></div></section>
    <div className={styles.provenance}><Info size={15} /><p>Counts are calculated from the authenticated company API response. Configuration changes appear after they have been saved and refreshed.</p></div>
  </div>;
}
