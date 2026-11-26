import { useRouter } from "@tanstack/react-router";
import { adminPaymentTotals, formatAdminBillingPeriod, formatAdminPlanSelectionStatus, formatAdminPlanStatus, useAdminData, useAdminStats } from "../../../../../hooks/useAdminData";
import { DashboardSkeleton } from "../../../../components/common/DashboardSkeleton";
import { AdminDataSeries } from "./AdminDataSeries";
import ui from "../../../../../styles/workspace.module.css";
import styles from "../../../../../styles/adminAnalytics.module.css";

export default function DashboardTab({ onViewCompany }: { onViewCompany?: (id: string) => void }) {
  const router = useRouter();
  const viewCompany = onViewCompany ?? ((id: string) => router.history.push(`/admin-dashboard?tab=companies&company=${encodeURIComponent(id)}`));
  const stats = useAdminStats();
  const companies = useAdminData();
  const totals = stats.data;
  const metrics = totals ? [
    { label: "Company records", value: totals.totalCompanies, note: "Total reported by dashboard statistics" },
    { label: "Recorded published status", value: totals.publishedCompanies, note: "Does not verify directory publication" },
    { label: "In onboarding", value: totals.onboardingCompanies, note: "Total reported by dashboard statistics" },
  ] : [];
  const payments = totals ? adminPaymentTotals(totals) : null;

  return <div className={`${ui.page} ${styles.page}`}>
    <header><h1 className={ui.title}>Admin overview</h1><p className={ui.description}>Company records and recorded payment amounts. Missing values are not estimated.</p></header>
    {stats.isPending ? <DashboardSkeleton variant="overview" label="Loading dashboard totals" /> : stats.isError ? <div className={styles.feedback} role="alert"><p className={ui.error}>Dashboard totals could not be loaded.</p><button type="button" className={ui.button} disabled={stats.isFetching} onClick={() => void stats.refetch()}>Retry totals</button></div> : !totals ? <div className={ui.empty}><h2>No dashboard totals returned</h2><p>Totals are unavailable, not zero.</p></div> : <dl className={styles.metrics}>{metrics.map((metric) => <div key={metric.label}><dt>{metric.label}</dt><dd>{metric.value?.toLocaleString() ?? "Not recorded"}</dd><span>{metric.note}</span></div>)}</dl>}
    {!stats.isPending && !stats.isError && totals && <section className={ui.panel} aria-labelledby="recorded-payments-title"><div className={ui.panelHeader}><h2 id="recorded-payments-title" className={ui.panelTitle}>Recorded payment amounts</h2></div><div className={ui.panelBody}>
      {payments === null ? <p className={ui.help}>Currency breakdown was not returned. Combined payment amounts are not displayed.</p> : <>
        {payments.entries.length > 0 ? <dl className={styles.metrics}>{payments.entries.map(([currency, value]) => <div key={currency}><dt>{currency}</dt><dd>{value.toLocaleString()}</dd><span>All-time recorded amount sum</span></div>)}</dl> : !payments.hasUnknownCurrency && <p className={ui.help}>No recorded payment amounts returned.</p>}
        {payments.hasUnknownCurrency && <p className={ui.help}>Some recorded amounts have an unknown currency and are not displayed. They may not be comparable.</p>}
      </>}
    </div></section>}
    <p className={ui.help}>Amounts are separated by their recorded currency. No currency conversion is applied; these are not verified settlements.</p>
    <div className={ui.gridTwo}>
      <section className={ui.panel}><div className={ui.panelHeader}><h2 className={ui.panelTitle}>Company registrations</h2></div><AdminDataSeries field="companyGrowthByYear" title="Company registrations by year" /></section>
      <section className={ui.panel}><div className={ui.panelHeader}><h2 className={ui.panelTitle}>Recorded payment amounts</h2></div><AdminDataSeries field="revenueByYear" title="Recorded payment amounts by year" /></section>
    </div>
    <section className={ui.panel} aria-labelledby="overview-companies-title"><div className={ui.panelHeader}><h2 id="overview-companies-title" className={ui.panelTitle}>Company records</h2><p className={ui.help}>Up to six records from the company list</p></div>
      {companies.isPending ? <DashboardSkeleton variant="table" label="Loading company records" /> : companies.isError ? <div className={`${ui.panelBody} ${styles.feedback}`} role="alert"><p className={ui.error}>Company records could not be loaded.</p><button type="button" className={ui.button} disabled={companies.isFetching} onClick={() => void companies.refetch()}>Retry companies</button></div> : !companies.data?.length ? <div className={ui.empty}><h3>No company records</h3><p>The server returned an empty company list.</p></div> : <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Overview company records table">
        <table className={styles.table}>
          <caption className={ui.visuallyHidden}>Company records with recorded plan state, latest selection, API count and company status</caption>
          <thead><tr>{["Company", "Recorded plan / activation", "Latest plan selection", "Recorded APIs", "Recorded company status", "Details"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{companies.data.slice(0, 6).map((company, index) => <tr key={company.id ?? index}>
            <th scope="row"><span className={styles.companyName}>{company.name ?? "Name not recorded"}</span><span className={styles.secondary}>{company.email ?? "Email not recorded"}</span></th>
            <td>{company.plan ?? "Not recorded"}<span className={styles.secondary}>{formatAdminPlanStatus(company.planStatus)}</span><span className={styles.secondary}>Billing: {formatAdminBillingPeriod(company.currentBillingPeriod)}</span></td>
            <td>{company.planSelection ? <>{company.planSelection.plan ?? "Plan not recorded"}<span className={styles.secondary}>{formatAdminPlanSelectionStatus(company.planSelection.status)}</span><span className={styles.secondary}>Billing: {formatAdminBillingPeriod(company.planSelection.billingPeriod)}</span></> : "Not recorded"}</td>
            <td>{company.apisCount?.toLocaleString() ?? "Not recorded"}</td>
            <td><span className={ui.badge}>{company.status ?? "Not recorded"}</span></td>
            <td>{company.id ? <button type="button" className={ui.button} aria-label={`View ${company.name ?? company.id}`} onClick={() => viewCompany(company.id!)}>View</button> : <span className={ui.help}>ID not recorded</span>}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      <div className={ui.panelBody}><p className={ui.help}>A saved plan name alone does not verify activation. Plan selections and company status are separate records, not proof of payment or live access.</p></div>
    </section>
  </div>;
}
