import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckIcon, LeftArrowIcon, RightArrowIcon, CreditCardIcon } from "../../../assets/icons";
import { getCompanyPlanCatalog, normalizeBillingContact, selectCompanyPlan, type PlanSelectionResult } from "../../../adapters/api/companyPlanApi";
import { useCompanySnapshot, useSaveCompanySnapshot } from "../../../hooks/useCompanySnapshot";
import { useAuthStore } from "../../../infrastructure/store/authStore";
import { useErrorStore } from "../../../infrastructure/store/errorStore";
import { getCatalogPlan, type PlanName, type BillingPeriod } from "../../../domain/plans/planCatalog";
import { PlanCatalog } from "./PlanCatalog";
import { DashboardSkeleton } from "../common/DashboardSkeleton";
import { CompanyDataState } from "../company/CompanyDataState";
import ui from "../../../styles/workspace.module.css";
import styles from "../../../styles/planSelectionFlow.module.css";
import type { PlanSelectionFlowProps } from "../../../interfaces/common/planSelectionFlow.interface";

export function PlanSelectionFlow({ context, onComplete, onBack }: PlanSelectionFlowProps) {
  const companyQuery = useCompanySnapshot();
  const updateCompany = useSaveCompanySnapshot();
  const catalog = useQuery({ queryKey: ["company-plan-catalog"], queryFn: getCompanyPlanCatalog, staleTime: 300_000, retry: 1 });
  const [view, setView] = useState<"plans" | "checkout" | "result">("plans");
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  const [selected, setSelected] = useState<PlanName | null>(null);
  const [contact, setContact] = useState({ name: "", email: "", company: "" });
  const [result, setResult] = useState<PlanSelectionResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<{ fingerprint: string; key: string } | null>(null);
  const submitting = useRef(false);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const isServerOffline = useErrorStore((state) => state.isServerOffline);
  const company = companyQuery.data;
  const plan = catalog.data?.plans.find((item) => item.name === selected);
  const amount = plan ? period === "annual" ? plan.annualTotal : plan.monthlyPrice : null;

  useEffect(() => { stepHeading.current?.focus(); }, [view]);

  const select = (name: PlanName) => {
    setSelected(name);
    setError("");
    setResult(null);
    setView("checkout");
    request.current = null;
    setContact({ name: company?.companyName || "", email: company?.email || "", company: company?.companyName || "" });
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!company || !plan || !selected || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    const companyId = company._id;
    try {
      const payload = { plan: selected, billingPeriod: period, billingContact: normalizeBillingContact(contact) };
      const fingerprint = JSON.stringify({ companyId, ...payload });
      if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, key: crypto.randomUUID() };
      const response = await selectCompanyPlan(companyId, { ...payload, idempotencyKey: request.current.key });
      if (useAuthStore.getState().user?.id !== companyId) return;
      updateCompany(response.data, companyId);
      setResult(response.result);
      setView("result");
    } catch (err) {
      request.current = null;
      setResult(null);
      const reason = err instanceof Error ? err.message : "Could not save this plan selection.";
      setError(`Payment declined and cancelled. No amount was charged to your account. (${reason})`);
      setView("plans");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const finish = async () => {
    if (submitting.current) return;
    if (!onComplete) { setView("plans"); return; }
    submitting.current = true;
    setBusy(true);
    setError("");
    try { await onComplete(); }
    catch (err) {
      request.current = null;
      setResult(null);
      const reason = err instanceof Error ? err.message : "Could not complete this step.";
      setError(`Payment declined and cancelled. No amount was charged to your account. (${reason})`);
      setView("plans");
    }
    finally { submitting.current = false; setBusy(false); }
  };

  if (!company) return <CompanyDataState loading={companyQuery.isPending} error={companyQuery.error} onRetry={() => companyQuery.refetch()} />;
  if (catalog.isPending) return <DashboardSkeleton label="Loading available plans" />;
  if (catalog.isError || !catalog.data) return <section className={`${ui.panel} ${ui.empty}`} role="alert">
    <h2>Plans could not be loaded</h2><p>The checkout cannot proceed without the server's plan catalog.</p>
    <button className={ui.button} type="button" disabled={catalog.isFetching} onClick={() => catalog.refetch()}>Retry plans</button>
  </section>;
  const active = company.planStatus === "active";
  const selection = company.planSelection;
  const money = (value: number | null | undefined) => value == null ? "By quotation" : new Intl.NumberFormat(undefined, { style: "currency", currency: catalog.data.currency }).format(value);
  const status = active ? "Active" : company.planStatus === "inactive" ? "Inactive" : "Not confirmed";

  return <div className={ui.page}>
    <header className={styles.header}>
      <div><h1 className={ui.title}>{context === "company" ? "Plans & billing" : "Choose your plan"}</h1><p className={ui.description}>Select a plan, review billing details, then save your choice to your company account.</p></div>
      <ol className={styles.steps} aria-label="Plan change progress">
        <li aria-current={view === "plans" ? "step" : undefined}>Plan</li>
        <li aria-current={view === "checkout" ? "step" : undefined}>Checkout</li>
        <li aria-current={view === "result" ? "step" : undefined}>Confirmation</li>
      </ol>
    </header>
    {context === "company" && <section className={styles.current} aria-label="Recorded plan and subscription status">
      <dl>
        <div><dt>Current plan</dt><dd>{company.currentPlan || "No plan recorded"}</dd></div>
        <div><dt>Plan status</dt><dd data-active={active}>{status}</dd></div>
        <div><dt>Billing period</dt><dd>{company.currentBillingPeriod === "annual" ? "Annual" : company.currentBillingPeriod === "monthly" ? "Monthly" : "Not recorded"}</dd></div>
      </dl>
      {!company.planStatus && <p>A saved plan name or company status does not confirm an active subscription.</p>}
      {company.currentPlan && !getCatalogPlan(company.currentPlan) && <p>Unrecognized plan: this saved label is outside the current catalog and is preserved.</p>}
      {selection && selection.status !== "active" && <p>Latest selection: <strong>{selection.plan}</strong> — {selection.status.replaceAll("_", " ")}. Your current plan is unchanged.</p>}
    </section>}
    {error && <p role="alert" className={ui.error}>{error}</p>}
    {view === "plans" && <>
      <PlanCatalog billingPeriod={period} onBillingPeriodChange={setPeriod} selectedPlan={selected} currentPlan={getCatalogPlan(company.currentPlan)?.name} prices={catalog.data.plans} onSelect={select} />
      <p className={ui.help}>Starter is free. Paid selections are saved as pending until a payment provider is connected. No card details are collected by this checkout. Listed plan features are not measurements of current usage or confirmation of enabled entitlements.</p>
      {onBack && <button className={ui.button} type="button" onClick={onBack}><LeftArrowIcon size={15} />{context === "company" ? "Back to dashboard" : "Back to simulation"}</button>}
    </>}
    {view === "checkout" && plan && <section className={styles.checkout} aria-labelledby="plan-checkout-title">
      <div className={styles.checkoutHeader}><h2 ref={stepHeading} tabIndex={-1} id="plan-checkout-title">Review {selected}</h2><button className={ui.button} type="button" disabled={busy} onClick={() => { setError(""); setView("plans"); }}><LeftArrowIcon size={14} />Change plan</button></div>
      <div className={styles.checkoutGrid}>
        <form className={`${ui.panel} ${styles.billingForm}`} onSubmit={submit} aria-busy={busy}>
          <h3>Billing contact</h3><p className={ui.help}>These contact details accompany your plan selection. Do not enter payment-card or bank details.</p>
          <fieldset disabled={busy} className={styles.billingFields}>
            <legend className={ui.visuallyHidden}>Billing contact details</legend>
            <label className={ui.field}><span className={ui.label}>Name</span><input className={ui.input} autoComplete="name" required maxLength={catalog.data.contactLimits.name} value={contact.name} onChange={(event) => setContact({ ...contact, name: event.target.value })} /></label>
            <label className={ui.field}><span className={ui.label}>Email</span><input className={ui.input} type="email" autoComplete="email" required maxLength={catalog.data.contactLimits.email} value={contact.email} onChange={(event) => setContact({ ...contact, email: event.target.value })} /></label>
            <label className={ui.field}><span className={ui.label}>Company (optional)</span><input className={ui.input} autoComplete="organization" maxLength={catalog.data.contactLimits.company} value={contact.company} onChange={(event) => setContact({ ...contact, company: event.target.value })} /></label>
          </fieldset>
          <div className={styles.paymentNote}><CreditCardIcon size={18} /><p>{selected === "Starter" ? "No payment required. An existing paid plan will not be cancelled automatically." : plan.requiresQuote ? "Enterprise requires a quotation. Your request will be saved without a charge." : "Card payments are not connected yet. Saving this selection does not charge you or activate paid access."}</p></div>
          <button type="submit" className={ui.primary} disabled={busy || isServerOffline}>{busy ? "Saving selection…" : selected === "Starter" ? "Confirm Starter plan" : plan.requiresQuote ? "Save quote request" : "Save pending plan"}<RightArrowIcon size={15} /></button>
        </form>
        <aside className={`${ui.panel} ${styles.summary}`} aria-label="Plan order summary">
          <h3>Order summary</h3>
          <dl>
            <div><dt>Plan</dt><dd>{selected}</dd></div>
            <div><dt>Billing</dt><dd>{period === "annual" ? "Annual" : "Monthly"}</dd></div>
            {period === "annual" && !plan.requiresQuote && <div><dt>Monthly equivalent</dt><dd>{money(plan.annualMonthlyPrice)}</dd></div>}
            <div><dt>{plan.requiresQuote ? "Price" : period === "annual" ? "Annual subtotal" : "Monthly subtotal"}</dt><dd>{money(amount)}</dd></div>
            <div><dt>Tax</dt><dd>{selected === "Starter" ? "Not applicable" : "Not calculated"}</dd></div>
            <div className={styles.total}><dt>Charged now</dt><dd>{money(0)}</dd></div>
          </dl>
          <p className={ui.help}>Prices are supplied by the backend. Pending requests do not replace your current active plan.</p>
        </aside>
      </div>
    </section>}
    {view === "result" && result && <section className={`${ui.panel} ${styles.result}`} aria-labelledby="plan-result-title">
      <CheckIcon size={28} />
      <h2 ref={stepHeading} tabIndex={-1} id="plan-result-title">{result.outcome === "activated" ? "Starter plan activated" : result.outcome === "unchanged" ? "Plan already current" : result.outcome === "pending_quote" ? "Quote request saved" : result.outcome === "pending_change" ? "Plan change request saved" : "Plan selection saved"}</h2>
      <p>{result.outcome === "activated" ? "Your free plan is now stored as active on your company account." : result.outcome === "pending_payment" ? "Your selection is pending payment. No payment was processed and your active plan is unchanged." : result.outcome === "pending_quote" ? "The enterprise request is stored on your account. A quotation is still required." : result.outcome === "pending_change" ? "Your existing plan has not been cancelled. The change is saved for review." : "The server confirms the existing plan selection. No new charge was made."}</p>
      <dl><div><dt>Selected plan</dt><dd>{result.plan}</dd></div><div><dt>Selection status</dt><dd>{result.outcome.replaceAll("_", " ")}</dd></div><div><dt>Payment</dt><dd>Not processed</dd></div></dl>
      <button type="button" className={ui.primary} disabled={busy || isServerOffline} onClick={finish}>{busy ? "Saving progress…" : context === "onboarding" ? "Continue to connector setup" : "Back to plans"}<RightArrowIcon size={15} /></button>
    </section>}
  </div>;
}
