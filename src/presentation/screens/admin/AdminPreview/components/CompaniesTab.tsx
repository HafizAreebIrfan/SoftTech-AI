import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { EyeIcon, LeftArrowIcon, RightArrowIcon } from "../../../../../assets/icons";
import { formatAdminBillingPeriod, formatAdminDate, formatAdminPlanSelectionStatus, formatAdminPlanStatus, useAdminData } from "../../../../../hooks/useAdminData";
import { DashboardSkeleton } from "../../../../components/common/DashboardSkeleton";
import ui from "../../../../../styles/workspace.module.css";
import styles from "../../../../../styles/adminAnalytics.module.css";

interface CompaniesTabProps {
  onViewCompany?: (id: string) => void;
}

const PAGE_SIZE = 8;

export default function CompaniesTab({ onViewCompany }: CompaniesTabProps) {
  const router = useRouter();
  const viewCompany = onViewCompany ?? ((id: string) => router.history.push(`/admin-dashboard?tab=companies&company=${encodeURIComponent(id)}`));
  const query = useAdminData();
  const [search, setSearch] = useState("");
  const [plan, setPlan] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const companies = query.data ?? [];
  const plans = [...new Set(companies.flatMap((company) => company.plan ? [company.plan] : []))].sort();
  const statuses = [...new Set(companies.flatMap((company) => company.status ? [company.status] : []))].sort();
  const searchTerm = search.trim().toLowerCase();
  const filtered = companies.filter((company) =>
    (!searchTerm || `${company.name ?? ""} ${company.email ?? ""}`.toLowerCase().includes(searchTerm)) &&
    (!plan || company.plan === plan) && (!status || company.status === status),
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * PAGE_SIZE;
  const apiCounts = companies.filter((company) => company.apisCount !== null);
  const apiTotal = apiCounts.reduce((total, company) => total + company.apisCount!, 0);
  const filtersActive = Boolean(search || plan || status);

  return <div className={`${ui.page} ${styles.page}`}>
    <header className={ui.pageHeader}>
      <div><h1 className={ui.title}>Companies</h1><p className={ui.description}>Review saved company records and their recorded status.</p></div>
      <button type="button" className={ui.button} disabled={query.isFetching} onClick={() => void query.refetch()}>{query.isFetching ? "Refreshing…" : "Refresh companies"}</button>
    </header>
    {query.isPending ? <DashboardSkeleton variant="table" label="Loading company records" /> : query.isError ? <div className={styles.feedback} role="alert">
      <p className={ui.error}>Company records could not be loaded. No estimated records are shown.</p>
      <button type="button" className={ui.button} disabled={query.isFetching} onClick={() => void query.refetch()}>Retry companies</button>
    </div> : <>
      <dl className={styles.metrics}>
        <div><dt>Company records</dt><dd>{companies.length.toLocaleString()}</dd><span>Returned by the company list</span></div>
        <div><dt>Recorded APIs</dt><dd>{apiCounts.length || companies.length === 0 ? apiTotal.toLocaleString() : "Not recorded"}</dd><span>{apiCounts.length < companies.length ? `Counts available for ${apiCounts.length} of ${companies.length} companies` : "Saved API records, not traffic or availability"}</span></div>
      </dl>
      <div className={styles.filters}>
        <label className={ui.field}><span className={ui.label}>Search companies</span><input className={ui.input} type="search" name="companySearch" autoComplete="off" value={search} placeholder="Company name or email…" onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
        <label className={ui.field}><span className={ui.label}>Recorded plan (not selection)</span><select className={ui.select} name="recordedPlan" value={plan} onChange={(event) => { setPlan(event.target.value); setPage(1); }}><option value="">All plans</option>{plans.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <label className={ui.field}><span className={ui.label}>Recorded company status</span><select className={ui.select} name="companyStatus" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option>{statuses.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        {filtersActive && <button type="button" className={ui.button} onClick={() => { setSearch(""); setPlan(""); setStatus(""); setPage(1); }}>Clear filters</button>}
      </div>
      <section className={ui.panel} aria-label="Company records">
        <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Company records table">
          <table className={styles.table}>
            <caption className={ui.visuallyHidden}>Saved companies, recorded plan activation, latest plan selections, APIs and company statuses</caption>
            <thead><tr>{["Company", "Recorded plan / activation", "Latest plan selection", "Recorded APIs", "Joined", "Recorded company status", "Details"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{filtered.slice(start, start + PAGE_SIZE).map((company, index) => <tr key={company.id ?? `record-${start + index}`}>
              <th scope="row"><span className={styles.companyName}>{company.name ?? "Name not recorded"}</span><span className={styles.secondary}>{company.email ?? "Email not recorded"}</span></th>
              <td>{company.plan ?? "Not recorded"}<span className={styles.secondary}>{formatAdminPlanStatus(company.planStatus)}</span><span className={styles.secondary}>Billing: {formatAdminBillingPeriod(company.currentBillingPeriod)}</span></td>
              <td>{company.planSelection ? <>{company.planSelection.plan ?? "Plan not recorded"}<span className={styles.secondary}>{formatAdminPlanSelectionStatus(company.planSelection.status)}</span><span className={styles.secondary}>Billing: {formatAdminBillingPeriod(company.planSelection.billingPeriod)}</span></> : "Not recorded"}</td>
              <td>{company.apisCount?.toLocaleString() ?? "Not recorded"}</td><td>{formatAdminDate(company.createdAt)}</td>
              <td><span className={ui.badge}>{company.status ?? "Not recorded"}</span></td>
              <td>{company.id ? <button type="button" className={ui.button} aria-label={`View ${company.name ?? company.id}`} onClick={() => viewCompany(company.id!)}><EyeIcon size={16} aria-hidden="true" />View</button> : <span className={ui.help}>ID not recorded</span>}</td>
            </tr>)}</tbody>
          </table>
        </div>
        {!filtered.length && <div className={ui.empty}><h2>{companies.length ? "No matching companies" : "No company records"}</h2><p>{companies.length ? "Change or clear the filters to view other records." : "Registered companies will appear here when the server returns them."}</p></div>}
        {filtered.length > 0 && <div className={styles.pagination}>
          <p className={ui.help} aria-live="polite">Showing {start + 1}–{Math.min(start + PAGE_SIZE, filtered.length)} of {filtered.length} companies</p>
          <div className={ui.actions}><button type="button" className={ui.button} aria-label="Previous companies page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><LeftArrowIcon size={16} aria-hidden="true" />Previous</button><span className={ui.help}>Page {currentPage} of {totalPages}</span><button type="button" className={ui.button} aria-label="Next companies page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>Next<RightArrowIcon size={16} aria-hidden="true" /></button></div>
        </div>}
      </section>
      <p className={ui.help}>A saved plan name alone does not verify activation. Latest plan selections are separate from the current recorded plan, and pending requests do not confirm activation or payment.</p>
      <p className={ui.help}>Recorded company status is metadata. It does not verify directory publication, token access, or API health.</p>
    </>}
  </div>;
}
