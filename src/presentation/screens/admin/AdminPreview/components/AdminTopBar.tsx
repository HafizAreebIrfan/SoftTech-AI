import React, { forwardRef } from "react";
import { MenuIcon as Menu, MoonIcon as Moon, LeftArrowIcon as PanelLeftClose, RightArrowIcon as PanelLeftOpen, SunIcon as Sun } from "../../../../../assets/icons";
import { useThemeStore } from "../../../../../hooks/usetheme";
import { useAuthStore } from "../../../../../infrastructure/store/authStore";
import s from "../../../../../styles/adminlayout.module.css";

interface AdminTopBarProps {
  planLabel?: string;
  isSidebarCollapsed?: boolean;
  isMobileViewport?: boolean;
  isMobileSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
}

const AdminTopBar = forwardRef<HTMLButtonElement, AdminTopBarProps>(
  (
    {
      planLabel,
      isSidebarCollapsed = false,
      isMobileViewport = false,
      isMobileSidebarOpen = false,
      onToggleSidebar,
    },
    ref,
  ) => {
    const { toggleTheme, isDark } = useThemeStore();
    const name = useAuthStore((state) => state.user?.name ?? "");
    const email = useAuthStore((state) => state.user?.email ?? "");
    const identity = name.trim() || email.trim();
    const initials = name.trim()
      ? name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()
      : email.trim().slice(0, 2).toUpperCase();

    return (
      <header className={s.topBar}>
        <div className={s.topBarLeft}>
          <button
            ref={ref}
            type="button"
            className={s.hamburgerBtn}
            onClick={onToggleSidebar}
            aria-label={isMobileViewport
              ? isMobileSidebarOpen ? "Close admin navigation" : "Open admin navigation"
              : isSidebarCollapsed ? "Expand admin navigation" : "Collapse admin navigation"}
            aria-controls="admin-navigation"
            aria-expanded={isMobileViewport ? isMobileSidebarOpen : !isSidebarCollapsed}
          >
            <span className={s.mobileMenuIcon} aria-hidden="true">
              <Menu size={20} />
            </span>
            <span className={s.desktopMenuIcon} aria-hidden="true">
              {isSidebarCollapsed ? (
                <PanelLeftOpen size={20} />
              ) : (
                <PanelLeftClose size={20} />
              )}
            </span>
          </button>
        </div>

        <div className={s.topBarRight}>
          <button
            type="button"
            className={s.topBarIconBtn}
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
          >
            {isDark ? <Sun size={19} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}
          </button>

          <div className={s.topBarDivider} aria-hidden="true" />

          <div className={s.topBarAvatarRow}>
            {planLabel && <span className={s.topBarPlanLabel}>{planLabel}</span>}
            <div className={s.topBarAvatarInitials} aria-label={identity ? `Administrator account: ${identity}` : "Administrator identity not recorded"} title={identity || "Identity not recorded"}>
              {initials || "—"}
            </div>
          </div>
        </div>
      </header>
    );
  },
);

AdminTopBar.displayName = "AdminTopBar";

export default AdminTopBar;
