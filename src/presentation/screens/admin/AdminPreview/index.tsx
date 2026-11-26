import React, { useEffect, useRef, useState } from "react";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { useAuthStore } from "../../../../infrastructure/store/authStore";
import { useThemeStore } from "../../../../hooks/usetheme";
import s from "../../../../styles/adminlayout.module.css";

import AdminSidebar from "./components/AdminSidebar";
import AdminTopBar from "./components/AdminTopBar";
import DashboardTab from "./components/DashboardTab";
import AnalyticsTab from "./components/AnalyticsTab";
import CompaniesTab from "./components/CompaniesTab";
import CompanyDetailScreen from "./components/CompanyDetailScreen";

type Tab = "dashboard" | "analytics" | "companies";
const AdminPreview: React.FC = () => {
  useThemeStore();
  const router = useRouter();
  const searchString = useRouterState({ select: (state) => state.location.searchStr });
  const params = new URLSearchParams(searchString);
  const companyId = params.get("company")?.trim() || null;
  const requestedTab = params.get("tab");
  const activeTab: Tab = companyId ? "companies" : requestedTab === "companies" || requestedTab === "analytics" ? requestedTab : "dashboard";
  const accountId = useAuthStore((state) => state.user?.id ?? "");
  const role = useAuthStore((state) => state.user?.role ?? "");
  const authenticated = useAuthStore((state) => state.isAuthenticated);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() => window.matchMedia("(max-width: 860px)").matches);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const mobileNavigationOpen = isMobileViewport && isMobileSidebarOpen;
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 860px)");
    const handleResize = () => {
      setIsMobileViewport(media.matches);
      setIsMobileSidebarOpen(false);
      if (media.matches && sidebarRef.current?.contains(document.activeElement)) menuButtonRef.current?.focus();
    };
    media.addEventListener("change", handleResize);
    return () => media.removeEventListener("change", handleResize);
  }, []);

  useEffect(() => {
    if (!mobileNavigationOpen) return;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setIsMobileSidebarOpen(false);
        window.requestAnimationFrame(() => menuButtonRef.current?.focus());
        return;
      }

      if (event.key !== "Tab") return;
      const focusableElements = sidebarRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      );
      if (!focusableElements?.length) return;
      const firstFocusable = focusableElements[0];
      const lastFocusable = focusableElements[focusableElements.length - 1];
      if (!sidebarRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? lastFocusable : firstFocusable).focus();
      } else if (event.shiftKey && document.activeElement === firstFocusable) {
        event.preventDefault();
        lastFocusable.focus();
      } else if (!event.shiftKey && document.activeElement === lastFocusable) {
        event.preventDefault();
        firstFocusable.focus();
      }
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    const focusFrame = window.requestAnimationFrame(() =>
      sidebarRef.current?.querySelector<HTMLButtonElement>("button")?.focus(),
    );
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileNavigationOpen]);

  const handleToggleSidebar = () => {
    if (isMobileViewport) {
      setIsMobileSidebarOpen((prev) => !prev);
      return;
    }
    setIsSidebarCollapsed((prev) => !prev);
  };

  const changeLocation = (tab: Tab, selectedCompany?: string) => {
    const search = new URLSearchParams(searchString);
    search.set("tab", tab);
    if (selectedCompany) search.set("company", selectedCompany);
    else search.delete("company");
    router.history.push(`${router.state.location.pathname}?${search.toString()}`);
    if (isMobileSidebarOpen) window.requestAnimationFrame(() => menuButtonRef.current?.focus());
    setIsMobileSidebarOpen(false);
  };

  const handleViewCompany = (id: string) => changeLocation("companies", id);
  const handleBackToCompanies = () => changeLocation("companies");
  const handleTabChange = (tab: Tab) => changeLocation(tab);

  return (
    <div className={s.adminShell}>
      <a className={s.skipLink} href="#admin-content" tabIndex={mobileNavigationOpen ? -1 : undefined}>Skip to admin content</a>
      <button
        type="button"
        className={`${s.sidebarOverlay} ${mobileNavigationOpen ? s.sidebarOverlayOpen : ""}`}
        onClick={() => {
          setIsMobileSidebarOpen(false);
          window.requestAnimationFrame(() => menuButtonRef.current?.focus());
        }}
        aria-label="Close admin navigation"
        aria-hidden="true"
        tabIndex={-1}
      />

      <AdminSidebar
        ref={sidebarRef}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        isCollapsed={!isMobileViewport && isSidebarCollapsed}
        isMobileOpen={mobileNavigationOpen}
        onCloseMobile={() => {
          setIsMobileSidebarOpen(false);
          window.requestAnimationFrame(() => menuButtonRef.current?.focus());
        }}
      />

      {/* ── Scrollable main area ── */}
      <div
        className={`${s.mainArea} ${isSidebarCollapsed ? s.mainAreaCollapsed : ""}`}
        inert={mobileNavigationOpen}
      >
        {/* Sticky top bar */}
        <AdminTopBar
          ref={menuButtonRef}
          isSidebarCollapsed={isSidebarCollapsed}
          isMobileViewport={isMobileViewport}
          isMobileSidebarOpen={mobileNavigationOpen}
          onToggleSidebar={handleToggleSidebar}
        />

        {/* Content */}
        <main id="admin-content" className={s.adminContent} tabIndex={-1}>
        {companyId ? (
          <CompanyDetailScreen
            key={`${accountId}:${role}:${authenticated}:${companyId}`}
            companyId={companyId}
            onBack={handleBackToCompanies}
          />
        ) : (
          <React.Fragment key={`${accountId}:${role}:${authenticated}`}>
            {activeTab === "dashboard" && <DashboardTab onViewCompany={handleViewCompany} />}
            {activeTab === "analytics" && <AnalyticsTab />}
            {activeTab === "companies" && <CompaniesTab onViewCompany={handleViewCompany} />}
          </React.Fragment>
        )}
        </main>
      </div>
    </div>
  );
};

export default AdminPreview;
