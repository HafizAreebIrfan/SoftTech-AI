import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ActivityIcon as Activity, ArrowUpRightIcon as ArrowUpRight, BarChartIcon as BarChart3, BoxIcon as Box, BracesIcon as Braces, ChevronDownIcon as ChevronDown, CodeIcon as Code2, CreditCardIcon as CreditCard, LogOutIcon as LogOut, MenuIcon as Menu, MoonIcon as Moon, Plus, RefreshIcon as RefreshCw, SlidersIcon as Settings2, SunIcon as Sun, CloseIcon as X } from "../../../../assets/icons";
import { logout } from "../../../../adapters/api/authApi";
import { useAuthStore } from "../../../../infrastructure/store/authStore";
import { useThemeStore } from "../../../../infrastructure/store/themeStore";
import { useCompanySnapshot } from "../../../../hooks/useCompanySnapshot";
import { summarizeCompany } from "../../../../domain/company/companySnapshot";
import { resolveApiUiPreferences } from "../../../../utils/mcp/apiUiPreferences";
import { showToast } from "../../../../utils/toast";
import { CompanyDataState } from "../../../components/company/CompanyDataState";
import ApiManagement from "../ApiManagement";
import CompanyAnalytics from "../CompanyAnalytics";
import Profile from "../Profile";
import McpSimulation from "../../onboarding/McpSimulation";
import Upgrade from "../../onboarding/Upgrade";
import { McpConnections } from "../../../components/integrations/McpConnections";
import ui from "../../../../styles/workspace.module.css";
import styles from "../../../../styles/companyDashboard.module.css";

const sections = {
  dashboard: { title: "Overview", description: "Your saved APIs and workspace configuration.", icon: Box },
  apis: { title: "API management", description: "Configure the APIs behind your MCP tools.", icon: Braces },
  simulation: { title: "MCP simulation", description: "Try a registered tool and inspect its answer.", icon: Code2 },
  analytics: { title: "Analytics", description: "A breakdown of your saved API configuration.", icon: BarChart3 },
  settings: { title: "Profile", description: "Organization details and widget appearance.", icon: Settings2 },
  integrations: { title: "MCP & Integrations", description: "Connect a client or prepare an OpenAI plugin package.", icon: Box },
  upgrade: { title: "Plans", description: "Compare plans and view your recorded subscription details.", icon: CreditCard },
} as const;
type Tab = keyof typeof sections;
const readTab = (): Tab => {
  const value = new URLSearchParams(window.location.search).get("tab");
  return value && Object.hasOwn(sections, value) ? value as Tab : "dashboard";
};

export default function CompanyDashboard() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const setAuth = useAuthStore((state) => state.setAuth);
  const { isDark, toggleTheme } = useThemeStore();
  const snapshot = useCompanySnapshot();
  const company = snapshot.data;
  const [tab, setTab] = useState<Tab>(readTab);
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const [settingsOpen, setSettingsOpen] = useState(tab === "settings" || tab === "integrations");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const sidebar = useRef<HTMLElement>(null);
  const mobileButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const metrics = company ? summarizeCompany(company.apis) : null;

  useEffect(() => {
    if (company && useAuthStore.getState().user?.id === company._id) setAuth(company);
  }, [company, setAuth]);

  useEffect(() => {
    const pop = () => {
      if (!window.dispatchEvent(new Event("company-before-navigate", { cancelable: true }))) {
        const currentTab = tabRef.current;
        window.history.pushState({ tab: currentTab }, "", `${window.location.pathname}${currentTab === "dashboard" ? "" : `?tab=${currentTab}`}`);
        showToast("Save or discard the API edits before leaving this page.", "warning");
        return;
      }
      const next = readTab(); setTab(next); if (next === "settings" || next === "integrations") setSettingsOpen(true);
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setMobileOpen(false); mobileButton.current?.focus(); }
      if (event.key !== "Tab") return;
      const nodes = sidebar.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled])');
      const visible = Array.from(nodes || []).filter((node) => node.getClientRects().length);
      const first = visible[0]; const last = visible[visible.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.body.classList.add(styles.scrollLocked);
    closeButton.current?.focus();
    window.addEventListener("keydown", keydown);
    return () => { document.body.classList.remove(styles.scrollLocked); window.removeEventListener("keydown", keydown); };
  }, [mobileOpen]);

  const changeTab = (next: Tab) => {
    if (tab === "apis" && !window.dispatchEvent(new Event("company-before-navigate", { cancelable: true }))) { showToast("Save or discard the API edits before leaving this page.", "warning"); return; }
    setTab(next);
    if (next === "settings" || next === "integrations") setSettingsOpen(true);
    if (mobileOpen) { setMobileOpen(false); mobileButton.current?.focus(); }
    const url = new URL(window.location.href);
    if (next === "dashboard") url.searchParams.delete("tab"); else url.searchParams.set("tab", next);
    window.history.pushState({ tab: next }, "", `${url.pathname}${url.search}${url.hash}`);
  };
  const signOut = async () => {
    if (!window.dispatchEvent(new Event("company-before-navigate", { cancelable: true }))) { showToast("Save or discard the API edits before signing out.", "warning"); return; }
    setSigningOut(true);
    try { await logout(); useAuthStore.getState().clearAuth(); navigate({ to: "/login" }); }
    catch (error) { showToast(error instanceof Error ? error.message : "Could not sign out.", "error"); }
    finally { setSigningOut(false); }
  };
  const navItem = (key: Tab) => {
    const item = sections[key]; const Icon = item.icon;
    return <a key={key} href={`/company-dashboard${key === "dashboard" ? "" : `?tab=${key}`}`} className={`${styles.navItem} ${tab === key ? styles.selected : ""}`} aria-current={tab === key ? "page" : undefined} onClick={(event) => { if (event.ctrlKey || event.metaKey || event.shiftKey) return; event.preventDefault(); changeTab(key); }}><Icon size={17} aria-hidden="true" /><span>{item.title}</span></a>;
  };

  return <div className={styles.workspace}>
    <a href="#company-content" className={styles.skip}>Skip to content</a>
    {mobileOpen && <button className={styles.overlay} type="button" aria-label="Close navigation" onClick={() => { setMobileOpen(false); mobileButton.current?.focus(); }} />}
    <aside ref={sidebar} className={`${styles.sidebar} ${mobileOpen ? styles.open : ""}`} id="company-navigation" aria-label="Company navigation">
      <div className={styles.brand}><div className={styles.brandMark}><Braces size={21} /></div><span>SoftTech AI</span><button ref={closeButton} type="button" aria-label="Close navigation" className={`${ui.iconButton} ${styles.mobileControl}`} onClick={() => { setMobileOpen(false); mobileButton.current?.focus(); }}><X size={18} /></button></div>
      <div className={styles.workspaceIdentity}><span className={styles.avatar}>{(company?.companyName || user?.name || "W").slice(0, 1).toUpperCase()}</span><div><strong>{company?.companyName || user?.name || "Workspace"}</strong><span>Company workspace</span></div></div>
      <nav className={styles.navigation} aria-label="Workspace sections">
        {(["dashboard", "apis", "simulation", "analytics"] as Tab[]).map(navItem)}
        <div className={styles.navSeparator} />
        {navItem("upgrade")}
        <button className={`${styles.navItem} ${tab === "settings" || tab === "integrations" ? styles.parentSelected : ""}`} type="button" aria-expanded={settingsOpen} aria-controls="company-settings-menu" onClick={() => setSettingsOpen((open) => !open)}><Settings2 size={17} /><span>Settings</span><ChevronDown size={15} className={settingsOpen ? styles.chevronOpen : styles.chevron} /></button>
        {settingsOpen && <div id="company-settings-menu" className={styles.submenu}>{navItem("settings")}{navItem("integrations")}</div>}
      </nav>
      <div className={styles.sidebarBottom}><span className={styles.accountEmail}>{company?.email || user?.email || ""}</span><button type="button" className={styles.navItem} onClick={signOut} disabled={signingOut}><LogOut size={17} /><span>{signingOut ? "Signing out…" : "Sign out"}</span></button></div>
    </aside>
    <div className={styles.mainArea}>
      <header className={styles.topbar}><div className={styles.breadcrumb}><button ref={mobileButton} type="button" className={`${ui.iconButton} ${styles.mobileControl}`} onClick={() => setMobileOpen(true)} aria-label="Open navigation" aria-expanded={mobileOpen} aria-controls="company-navigation"><Menu size={19} /></button><span>Workspace</span><span className={styles.breadcrumbDivider}>/</span><strong>{sections[tab].title}</strong></div><div className={ui.actions}><button className={ui.iconButton} type="button" onClick={() => snapshot.refetch()} disabled={snapshot.isFetching} aria-label="Refresh saved company data"><RefreshCw size={16} className={snapshot.isFetching ? styles.spinning : ""} /></button><button type="button" className={ui.iconButton} onClick={toggleTheme} aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}>{isDark ? <Sun size={17} /> : <Moon size={17} />}</button></div></header>
      <main id="company-content" className={styles.content}>
        {snapshot.isError && company && <div role="alert" className={ui.error}>Refresh failed. Displaying the last saved response, which may be out of date.</div>}
        {!company ? <CompanyDataState loading={snapshot.isPending} error={snapshot.error} onRetry={() => snapshot.refetch()} /> : <>
          {tab === "dashboard" && metrics && <div className={ui.page}>
            <div className={ui.pageHeader}><div><h1 className={ui.title}>Your integration workspace</h1><p className={ui.description}>Configure your APIs, test their tools, and connect your clients.</p></div><button className={ui.primary} type="button" onClick={() => changeTab("apis")}><Plus size={16} />Manage APIs</button></div>
            <dl className={styles.metrics}>
              <div><dt>Registered APIs</dt><dd>{metrics.total}</dd><span>Saved in this workspace</span></div>
              <div><dt>Widget-enabled APIs</dt><dd>{metrics.widgets}</dd><span>{metrics.maps} with maps enabled</span></div>
              <div><dt>Authentication configured</dt><dd>{metrics.authConfigured}<small> / {metrics.total}</small></dd><span>Configuration, not a security test</span></div>
              <div><dt>Current plan</dt><dd className={styles.planValue}>{company.currentPlan || "Not recorded"}</dd><span>{company.planStatus === "active" ? "Active" : company.planStatus === "inactive" ? "Inactive" : "Activation not confirmed"}{company.planSelection && company.planSelection.status !== "active" ? ` · ${company.planSelection.plan} ${company.planSelection.status.replaceAll("_", " ")}` : ""}</span><button type="button" onClick={() => changeTab("upgrade")}>View plans <ArrowUpRight size={13} /></button></div>
            </dl>
            <section className={styles.nextAction}><div className={styles.nextIcon}><Box size={24} /></div><div><h2>Connect your MCP server</h2><p>One URL for your clients. An OpenAI package when you are ready to prepare a listing.</p></div><button className={ui.button} type="button" onClick={() => changeTab("integrations")}>MCP & Integrations <ArrowUpRight size={15} /></button></section>
            <section className={ui.panel}><div className={ui.panelHeader}><div><h2 className={ui.panelTitle}>Registered tools</h2><p className={ui.description}>Saved configuration, not live execution status.</p></div><button className={ui.button} onClick={() => changeTab("apis")} type="button">Manage APIs</button></div>
              {!company.apis.length ? <div className={ui.empty}><Braces size={26} /><h3>No APIs registered</h3><p>Add an API to start building your MCP tools.</p></div> : <div className={styles.tableWrap}><table className={styles.table}><caption className={ui.visuallyHidden}>Saved API tools and widget configuration</caption><thead><tr><th>API</th><th>Tool identifier</th><th>Method</th><th>Response</th></tr></thead><tbody>{company.apis.map((api, index) => <tr key={api.id || api.mcpToolName || index}><td><strong>{api.name || "Unnamed API"}</strong><span>{String(api.endpoint || "")}</span></td><td className={ui.mono}>{api.mcpToolName || "Not assigned"}</td><td><span className={ui.badge}>{api.method || "Unknown"}</span></td><td>{api.bodyMode === "multipart" ? "Upload status only" : resolveApiUiPreferences(api).isWidgetEnabled ? "Widget enabled" : "Text only"}</td></tr>)}</tbody></table></div>}
            </section>
            <div className={styles.dataNote}><Activity size={16} /><p>Historical request counts and latency are not collected by the current company API. Analytics shows your saved configuration instead.</p></div>
          </div>}
          {tab === "apis" && <ApiManagement embedMode onNavigateToUpgrade={() => changeTab("upgrade")} onNavigateToSimulation={() => changeTab("simulation")} />}
          {tab === "simulation" && <McpSimulation context="company" isEmbeddedInDashboard />}
          {tab === "analytics" && <CompanyAnalytics embedMode />}
          {tab === "settings" && <Profile embedMode />}
          {tab === "integrations" && <McpConnections />}
          {tab === "upgrade" && <Upgrade isEmbeddedInDashboard onGoBack={() => changeTab("dashboard")} />}
        </>}
      </main>
    </div>
  </div>;
}
