import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";
import { LeftArrowIcon } from "../../../../../assets/icons";
import { ADMIN_COMPANY_STATUSES, type AdminCompanyStatus } from "../../../../../adapters/api/adminApi";
import { formatAdminBillingPeriod, formatAdminDate, formatAdminPlanSelectionStatus, formatAdminPlanStatus, useAdminCompany, useUpdateAdminCompanyStatus } from "../../../../../hooks/useAdminData";
import { DashboardSkeleton } from "../../../../components/common/DashboardSkeleton";
import ui from "../../../../../styles/workspace.module.css";
import styles from "../../../../../styles/adminAnalytics.module.css";

interface CompanyDetailScreenProps {
  companyId?: string;
  onBack?: () => void;
}

function StatusDialog({ companyId, currentStatus, onClose }: { companyId: string; currentStatus: string | null; onClose: (saved: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const mutation = useUpdateAdminCompanyStatus(companyId);
  const [status, setStatus] = useState<string>(currentStatus && ADMIN_COMPANY_STATUSES.includes(currentStatus as AdminCompanyStatus) ? currentStatus : "");
  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    if (element && !element.open) element.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending || status === currentStatus || !ADMIN_COMPANY_STATUSES.includes(status as AdminCompanyStatus)) return;
    try {
      await mutation.mutateAsync(status as AdminCompanyStatus);
      onClose(true);
    } catch {
      // Keep the chosen value and the dialog open so the request can be retried.
    }
  };
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="company-status-title" aria-describedby="company-status-help" onCancel={(event) => { event.preventDefault(); if (!mutation.isPending) onClose(false); }}>
    <form className={ui.form} onSubmit={submit} aria-busy={mutation.isPending}>
      <h2 id="company-status-title" className={ui.panelTitle}>Manage status</h2>
      <p id="company-status-help" className={ui.description}>Change the recorded company status only. This does not publish to the directory or revoke tokens. It does not change plan activation or process a payment.</p>
      <div className={ui.field}><span className={ui.label}>Current recorded company status</span><span className={ui.badge}>{currentStatus ?? "Not recorded"}</span></div>
      <label className={ui.field}><span className={ui.label}>New recorded company status</span><select className={ui.select} name="status" value={status} required disabled={mutation.isPending} autoFocus onChange={(event) => { setStatus(event.target.value); mutation.reset(); }}><option value="" disabled>Choose a status</option>{ADMIN_COMPANY_STATUSES.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
      {mutation.isError && <p className={ui.error} role="alert">{mutation.error.message || "The status could not be saved. Try again."}</p>}
      <div className={styles.dialogActions}><button type="button" className={ui.button} disabled={mutation.isPending} onClick={() => onClose(false)}>Cancel</button><button type="submit" className={ui.primary} disabled={mutation.isPending || !status || status === currentStatus}>{mutation.isPending ? "Saving status…" : "Save status"}</button></div>
    </form>
  </dialog>;
}

export default function CompanyDetailScreen({ companyId = "", onBack }: CompanyDetailScreenProps) {
  const router = useRouter();
  const backToCompanies = onBack ?? (() => router.history.push("/admin-dashboard?tab=companies"));
  const query = useAdminCompany(companyId);
  const [editingStatus, setEditingStatus] = useState(false);
  const [saved, setSaved] = useState(false);
  const manageButton = useRef<HTMLButtonElement>(null);
  const company = query.data;
  const selection = company?.planSelection;
  const billingContact = selection?.billingContact;
  const onboarding = company?.isDashboardOnboardingDone === true ? "Complete" : company?.onboardingStep != null ? `Step ${company.onboardingStep}` : company?.isDashboardOnboardingDone === false ? "Incomplete" : "Not recorded";
  const closeStatus = (didSave: boolean) => {
    setEditingStatus(false);
    setSaved(didSave);
    window.requestAnimationFrame(() => manageButton.current?.focus());
  };

  return <div className={`${ui.page} ${styles.page}`}>
    <div><button type="button" className={ui.button} onClick={backToCompanies}><LeftArrowIcon size={16} aria-hidden="true" />Back to companies</button></div>
    {!companyId ? <div className={ui.empty}><h1 className={ui.title}>Choose a company</h1><p>Return to the company list to open a saved record.</p></div> : query.isPending ? <DashboardSkeleton variant="detail" label="Loading company details" /> : query.isError ? <div className={styles.feedback} role="alert"><h1 className={ui.title}>Company details unavailable</h1><p className={ui.error}>This company record could not be loaded. No estimated details are shown.</p><button type="button" className={ui.button} disabled={query.isFetching} onClick={() => void query.refetch()}>Retry company details</button></div> : !company ? <div className={ui.empty}><h1 className={ui.title}>Company not found</h1><p>No company detail was returned for this ID. Return to the list or refresh this record.</p><button type="button" className={ui.button} disabled={query.isFetching} onClick={() => void query.refetch()}>Refresh company</button></div> : <>
      <header className={ui.pageHeader}><div><h1 className={ui.title}>{company.name ?? "Company name not recorded"}</h1><p className={ui.description}>{company.email ?? "Email not recorded"}</p>{company.phone && <p className={ui.help}>{company.phone}</p>}</div><button ref={manageButton} type="button" className={ui.button} onClick={() => { setSaved(false); setEditingStatus(true); }}>Manage status</button></header>
      {saved && <p role="status" className={ui.help}>Recorded company status saved.</p>}
      <div className={styles.detailGrid}>
        <section className={ui.panel} aria-labelledby="company-info-heading"><div className={ui.panelHeader}><h2 id="company-info-heading" className={ui.panelTitle}>Company information</h2></div><dl className={styles.info}>
          <div><dt>Company ID</dt><dd className={ui.mono}>{company.id ?? companyId}</dd></div>
          <div><dt>Recorded company status</dt><dd><span className={ui.badge}>{company.status ?? "Not recorded"}</span></dd></div>
          <div><dt>MCP slug</dt><dd>{company.mcpSlug ?? "Not recorded"}</dd></div>
          <div><dt>Joined</dt><dd>{formatAdminDate(company.createdAt)}</dd></div>
          <div><dt>Recorded APIs</dt><dd>{company.apisCount?.toLocaleString() ?? "Not recorded"}</dd></div>
          <div><dt>Dashboard onboarding</dt><dd>{onboarding}</dd></div>
        </dl></section>
        <section className={ui.panel} aria-labelledby="company-apis-heading"><div className={ui.panelHeader}><h2 id="company-apis-heading" className={ui.panelTitle}>Recorded APIs{company.apis !== null ? ` (${company.apis.length})` : ""}</h2></div>
          {company.apis === null ? <div className={ui.empty}><h3>API details not returned</h3><p>The company record does not include an API list. Any recorded count is shown separately.</p></div> : company.apis.length === 0 ? <div className={ui.empty}><h3>No recorded APIs</h3><p>This company has no API records in the returned list.</p></div> : <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Company API records table"><table className={styles.table}><caption className={ui.visuallyHidden}>Recorded API configuration, not live availability</caption><thead><tr>{["Name", "Endpoint", "Method", "Authentication type", "Recorded API status"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{company.apis.map((api, index) => <tr key={api.id ?? index}><th scope="row">{api.name ?? "Not recorded"}</th><td className={ui.mono}>{api.endpoint ?? "Not recorded"}</td><td>{api.method ?? "Not recorded"}</td><td>{api.authType ?? "Not recorded"}</td><td>{api.status ?? "Not recorded"}</td></tr>)}</tbody></table></div>}
          <div className={ui.panelBody}><p className={ui.help}>Saved API configuration does not confirm endpoint health or traffic. Credentials are not displayed.</p></div>
        </section>
      </div>
      <section className={ui.panel} aria-labelledby="company-plan-heading">
        <div className={ui.panelHeader}><h2 id="company-plan-heading" className={ui.panelTitle}>Plan and billing records</h2></div>
        <div className={styles.planGrid}>
          <section aria-labelledby="company-current-plan-heading">
            <h3 id="company-current-plan-heading" className={styles.sectionTitle}>Current recorded plan</h3>
            <dl className={styles.info}>
              <div><dt>Recorded plan name</dt><dd>{company.plan ?? "Not recorded"}</dd></div>
              <div><dt>Recorded plan status</dt><dd>{formatAdminPlanStatus(company.planStatus)}</dd></div>
              <div><dt>Current billing period</dt><dd>{formatAdminBillingPeriod(company.currentBillingPeriod)}</dd></div>
              <div><dt>Plan activation date</dt><dd>{formatAdminDate(company.planActivatedAt)}</dd></div>
            </dl>
          </section>
          <section aria-labelledby="company-plan-selection-heading">
            <h3 id="company-plan-selection-heading" className={styles.sectionTitle}>Latest plan selection</h3>
            {selection ? <dl className={styles.info}>
              <div><dt>Selected plan</dt><dd>{selection.plan ?? "Not recorded"}</dd></div>
              <div><dt>Selection status</dt><dd>{formatAdminPlanSelectionStatus(selection.status)}</dd></div>
              <div><dt>Selected billing period</dt><dd>{formatAdminBillingPeriod(selection.billingPeriod)}</dd></div>
              <div><dt>Requested on</dt><dd>{formatAdminDate(selection.requestedAt)}</dd></div>
              <div><dt>Billing contact</dt><dd>{billingContact ? <>{billingContact.name ?? "Name not recorded"}<span className={styles.secondary}>{billingContact.email ?? "Email not recorded"}</span>{billingContact.company && <span className={styles.secondary}>{billingContact.company}</span>}</> : "Not recorded"}</dd></div>
            </dl> : <div className={ui.panelBody}><p className={ui.help}>No plan selection was returned.</p></div>}
          </section>
        </div>
        <div className={ui.panelBody}><p className={ui.help}>A saved plan name alone does not verify activation. Plan status and the latest selection are separate records; pending payment, quote, or change requests do not activate a plan or confirm a payment. An active record is not proof of a provider settlement.</p></div>
      </section>
      <p className={ui.help}>Recorded company status does not confirm directory publication or token access.</p>
    </>}
    {editingStatus && company && <StatusDialog companyId={companyId} currentStatus={company.status} onClose={closeStatus} />}
  </div>;
}
