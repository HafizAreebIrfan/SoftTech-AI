import { useEffect, useState } from "react";
import { BuildingIcon as Building2, CheckIcon as Check, SaveIcon as Save } from "../../../../assets/icons";
import { saveCompanyUiSelection } from "../../../../adapters/api/authApi";
import { useCompanySnapshot, useSaveCompanySnapshot } from "../../../../hooks/useCompanySnapshot";
import { useAuthStore } from "../../../../infrastructure/store/authStore";
import { useThemeStore } from "../../../../infrastructure/store/themeStore";
import { CompanyDataState } from "../../../components/company/CompanyDataState";
import ui from "../../../../styles/workspace.module.css";
import styles from "../../../../styles/profile.module.css";

export default function Profile({ embedMode = false }: { embedMode?: boolean }) {
  const query = useCompanySnapshot();
  const saveSnapshot = useSaveCompanySnapshot();
  const colors = useThemeStore((state) => state.colors);
  const [accent, setAccent] = useState("");
  const [audience, setAudience] = useState("customer");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!query.data) return;
    setAccent(query.data.uiPreference?.themeColor || colors.SwatchIndigo);
    setAudience(query.data.uiPreference?.audienceDefault || "customer");
  }, [query.data, colors.SwatchIndigo]);
  const submit = async () => {
    if (!query.data || saving) return;
    if (!/^#[0-9a-f]{6}$/i.test(accent)) { setError("Enter a six-digit hex color, such as #6366f1."); return; }
    const companyId = query.data._id;
    setSaving(true); setError(""); setSaved(false);
    try {
      const response = await saveCompanyUiSelection(companyId, { ...query.data.uiPreference, themeColor: accent, audienceDefault: audience } as any);
      if (!response.success) throw new Error(response.message || "Could not save appearance.");
      saveSnapshot(response.data, companyId);
      if (useAuthStore.getState().user?.id === companyId) setSaved(true);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save appearance."); }
    finally { setSaving(false); }
  };
  if (!query.data) return <CompanyDataState loading={query.isPending} error={query.error} onRetry={() => query.refetch()} />;
  const company = query.data;
  const presets = [
    ["Indigo", colors.SwatchIndigo], ["Emerald", colors.SwatchEmerald], ["Crimson", colors.SwatchCrimson],
    ["Ocean", colors.SwatchOcean], ["Violet", colors.SwatchViolet], ["Amber", colors.SwatchAmber], ["Slate", colors.SwatchSlate],
  ];
  const date = company.createdAt && !Number.isNaN(Date.parse(company.createdAt)) ? new Date(company.createdAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : "Not recorded";
  return <div className={`${ui.page} ${!embedMode ? styles.standalone : ""}`}>
    <div className={ui.pageHeader}><div><h1 className={ui.title}>Profile & appearance</h1><p className={ui.description}>Your saved organization details and the appearance of your MCP widgets.</p></div></div>
    <section className={ui.panel}><div className={ui.panelHeader}><div className={styles.identity}><span className={styles.identityIcon}><Building2 size={23} /></span><div><h2 className={ui.panelTitle}>{company.companyName || "Unnamed workspace"}</h2><p className={ui.description}>{company.email || "Email not recorded"}</p></div></div></div><dl className={styles.details}><div><dt>Current plan</dt><dd>{company.currentPlan || "No plan recorded"}<small>{company.planStatus === "active" ? "Active on this company account" : company.planStatus === "inactive" ? "Inactive" : "Subscription activation is not confirmed."}</small></dd></div><div><dt>Billing period</dt><dd>{company.currentBillingPeriod === "annual" ? "Annual" : company.currentBillingPeriod === "monthly" ? "Monthly" : "Not recorded"}</dd></div>{company.planSelection && company.planSelection.status !== "active" && <div><dt>Pending plan selection</dt><dd>{company.planSelection.plan}<small>{company.planSelection.status.replaceAll("_", " ")}; current plan unchanged.</small></dd></div>}<div><dt>Company status</dt><dd>{company.status || "Not recorded"}</dd></div><div><dt>Registered</dt><dd>{date}</dd></div><div><dt>MCP identifier</dt><dd className={ui.mono}>{company.mcpSlug || "Not available"}</dd></div></dl></section>
    <section className={ui.panel}><div className={ui.panelHeader}><div><h2 className={ui.panelTitle}>Widget appearance</h2><p className={ui.description}>Choose the accent and default audience for your generated widgets.</p></div></div><form className={`${ui.panelBody} ${ui.form}`} onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <fieldset className={styles.presets}><legend className={ui.label}>Accent presets</legend><div>{presets.map(([name, hex]) => <button key={name} type="button" className={`${styles.preset} ${accent.toLowerCase() === hex.toLowerCase() ? styles.presetSelected : ""}`} aria-pressed={accent.toLowerCase() === hex.toLowerCase()} onClick={() => { setAccent(hex); setSaved(false); }}><span className={`${styles.swatch} ${styles[name.toLowerCase()]}`} />{name}{accent.toLowerCase() === hex.toLowerCase() && <Check size={14} />}</button>)}</div></fieldset>
      <div className={ui.gridTwo}><label className={ui.field}><span className={ui.label}>Custom accent</span><div className={styles.colorInput}><input type="color" aria-label="Choose accent color" value={/^#[0-9a-f]{6}$/i.test(accent) ? accent : colors.SwatchIndigo} onChange={(event) => { setAccent(event.target.value); setSaved(false); }} /><input className={ui.input} aria-label="Accent hex value" value={accent} maxLength={7} onChange={(event) => { setAccent(event.target.value); setSaved(false); }} /></div></label><label className={ui.field}><span className={ui.label}>Default audience</span><select className={ui.select} value={audience} onChange={(event) => { setAudience(event.target.value); setSaved(false); }}><option value="customer">Customer</option><option value="admin">Admin</option></select></label></div>
      {error && <p role="alert" className={ui.error}>{error}</p>}
      <div className={ui.actions}><button type="submit" className={ui.primary} disabled={saving}><Save size={15} />{saving ? "Saving…" : "Save appearance"}</button>{saved && <span className={styles.saved} role="status"><Check size={14} />Saved to your workspace</span>}</div>
    </form></section>
  </div>;
}
