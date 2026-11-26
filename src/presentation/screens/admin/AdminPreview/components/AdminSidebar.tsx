import React, { forwardRef } from "react";
import { BarChartIcon as BarChart3, BuildingIcon as Building2, LayoutGridIcon as LayoutDashboard, LogOutIcon as LogOut, CloseIcon as X } from "../../../../../assets/icons";
import s from "../../../../../styles/adminlayout.module.css";
import { logout } from "../../../../../adapters/api/authApi";
import { showToast } from "../../../../../utils";
import { useNavigate } from "@tanstack/react-router";
import { useAuthStore } from "../../../../../infrastructure/store/authStore";

type Tab = "dashboard" | "analytics" | "companies";

interface AdminSidebarProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  isCollapsed?: boolean;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const AdminSidebar = forwardRef<HTMLElement, AdminSidebarProps>(({
  activeTab,
  onTabChange,
  isCollapsed = false,
  isMobileOpen = false,
  onCloseMobile,
}, ref) => {
  const navigate = useNavigate();
  const clearAuth = useAuthStore((state) => state.clearAuth);

  const navItems = [
    { id: "dashboard" as const, label: "Dashboard", Icon: LayoutDashboard },
    { id: "analytics" as const, label: "Analytics", Icon: BarChart3 },
    { id: "companies" as const, label: "Companies", Icon: Building2 },
  ];

  const handleLogout = () => {
    logout()
      .then(() => {
        clearAuth();
        showToast("Signed out successfully.", "success");
        navigate({ to: "/login" });
      })
      .catch((err: any) => {
        showToast(
          err.message || "Failed to sign out. Please try again.",
          "error",
        );
      });
  };

  return (
    <aside
      ref={ref}
      id="admin-navigation"
      className={`${s.sidebar} ${isCollapsed ? s.sidebarCollapsed : ""} ${isMobileOpen ? s.sidebarMobileOpen : ""}`}
      role={isMobileOpen ? "dialog" : undefined}
      aria-modal={isMobileOpen ? true : undefined}
      aria-label="Admin navigation"
    >
      <div className={s.sidebarHeader}>
        <div
          className={`${s.sidebarBrand} ${isCollapsed ? s.sidebarBrandCollapsed : ""}`}
        >
          {isCollapsed ? (
            <span className={s.sidebarBrandIcon} aria-label="SoftTech AI">
              S
            </span>
          ) : (
            <>
              <span className={s.sidebarBrandTitle}>SoftTech AI</span>
              <p className={s.sidebarBrandSub}>Administration</p>
            </>
          )}
        </div>
        <button
          type="button"
          className={s.sidebarMobileClose}
          onClick={onCloseMobile}
          aria-label="Close admin navigation"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <nav className={s.sidebarNav} aria-label="Admin dashboard sections">
        {navItems.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            title={isCollapsed ? label : undefined}
            aria-label={isCollapsed ? label : undefined}
            aria-current={activeTab === id ? "page" : undefined}
            className={`${s.navItem} ${activeTab === id ? s.navItemActive : ""} ${isCollapsed ? s.navItemCollapsed : ""}`}
            onClick={() => onTabChange(id)}
          >
            <Icon className={s.navIcon} size={20} aria-hidden="true" />
            {!isCollapsed && <span className={s.navLabel}>{label}</span>}
            {isCollapsed && (
              <span className={s.mobileCollapsedLabel}>{label}</span>
            )}
          </button>
        ))}
      </nav>

      <div
        className={`${s.sidebarFooter} ${isCollapsed ? s.sidebarFooterCollapsed : ""}`}
      >
        <button
          type="button"
          className={`${s.logoutBtn} ${isCollapsed ? s.logoutBtnCollapsed : ""}`}
          title={isCollapsed ? "Sign out" : undefined}
          aria-label={isCollapsed ? "Sign out" : undefined}
          onClick={handleLogout}
        >
          <LogOut size={20} aria-hidden="true" />
          {!isCollapsed && <span>Sign out</span>}
          {isCollapsed && <span className={s.mobileCollapsedLabel}>Sign out</span>}
        </button>
      </div>
    </aside>
  );
});

AdminSidebar.displayName = "AdminSidebar";

export default AdminSidebar;
