import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import BoltIcon from "../../../assets/icons/BoltIcon";
import ChevronDownIcon from "../../../assets/icons/ChevronDownIcon";
import CloseIcon from "../../../assets/icons/CloseIcon";
import { LogOutIcon } from "../../../assets/icons";
import MenuIcon from "../../../assets/icons/MenuIcon";
import MoonIcon from "../../../assets/icons/MoonIcon";
import SunIcon from "../../../assets/icons/SunIcon";
import UserIcon from "../../../assets/icons/UserIcon";
import { logout } from "../../../adapters/api/authApi";
import { useAuthStore } from "../../../infrastructure/store/authStore";
import { useThemeStore } from "../../../infrastructure/store/themeStore";
import { isDashboardOnboardingDone } from "../../screens/auth/Signup/Onboarding/onboardingStep";
import { PublicAnchor } from "./PublicAnchor";
import styles from "../../../styles/navbar.module.css";

const navigation = [
  { label: "Product", hash: "features-section" },
  { label: "How it works", hash: "scroll-track" },
  { label: "Use cases", hash: "industry-stack-section" },
  { label: "Pricing", hash: "pricing-section" },
] as const;

const Navbar = () => {
  const navigate = useNavigate();
  const isDark = useThemeStore((state) => state.isDark);
  const toggleTheme = useThemeStore((state) => state.toggleTheme);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);
  const clearAuth = useAuthStore((state) => state.clearAuth);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const isDev = import.meta.env.DEV;

  const dashboardPath = isDashboardOnboardingDone(user) ? "/company-dashboard" : "/onboarding_dashboard";
  const displayName = user?.name || user?.email || "Account";

  const handleSignOut = async () => {
    setProfileOpen(false);
    setMenuOpen(false);
    try {
      await logout();
    } catch {
      // Clear local auth even if server logout call fails
    } finally {
      localStorage.removeItem("authToken");
      localStorage.removeItem("refreshToken");
      clearAuth();
      navigate({ to: "/", replace: true });
    }
  };

  useEffect(() => {
    const globalNavbar = document.getElementById("top-navbar");
    if (!globalNavbar) return;
    const wasHidden = globalNavbar.hidden;
    globalNavbar.hidden = true;
    return () => { globalNavbar.hidden = wasHidden; };
  }, []);

  useEffect(() => {
    if (!menuOpen && !profileOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (profileOpen) setProfileOpen(false);
        if (menuOpen) {
          setMenuOpen(false);
          menuButton.current?.focus();
        }
      }
    };
    const handlePointerDown = (event: MouseEvent) => {
      if (profileOpen && profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    };
    const desktop = window.matchMedia?.("(min-width: 1040px)");
    const closeOnDesktop = () => { if (desktop?.matches) setMenuOpen(false); };
    document.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handlePointerDown);
    desktop?.addEventListener("change", closeOnDesktop);
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handlePointerDown);
      desktop?.removeEventListener("change", closeOnDesktop);
    };
  }, [menuOpen, profileOpen]);

  return (
    <header className={styles.navbar}>
      <a className={styles.skipLink} href="#main-content">Skip to content</a>
      <div className={styles.navbarContainer}>
        <Link to="/" className={styles.brand} aria-label="SoftTech AI home" onClick={() => setMenuOpen(false)}><span className={styles.brandMark} aria-hidden="true"><BoltIcon size={22} /></span><span>SoftTech AI</span></Link>
        <nav className={styles.navLinks} aria-label="Main navigation">{navigation.map((item) => <PublicAnchor key={item.hash} hash={item.hash} className={styles.navLink}>{item.label}</PublicAnchor>)}</nav>
        <div className={styles.navActions}>
          <button id="theme-toggle" type="button" className={styles.iconButton} onClick={toggleTheme} aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}>{isDark ? <SunIcon size={18} /> : <MoonIcon size={18} />}</button>
          {isAuthenticated && user ? (
            <div className={styles.profileWrapper} ref={profileRef}>
              <button
                type="button"
                className={styles.profileTrigger}
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                onClick={() => setProfileOpen((open) => !open)}
              >
                <span className={styles.profileAvatar} aria-hidden="true">
                  <UserIcon size={16} />
                </span>
                <span className={styles.profileName}>{displayName}</span>
                <ChevronDownIcon size={14} className={profileOpen ? styles.profileChevronRotated : ""} />
              </button>
              {profileOpen && (
                <div className={styles.profileMenu} role="menu" aria-label="Account menu">
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.profileMenuItem}
                    onClick={() => {
                      setProfileOpen(false);
                      navigate({ to: dashboardPath });
                    }}
                  >
                    Dashboard
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.profileMenuItem}
                    onClick={() => {
                      setProfileOpen(false);
                      navigate({ to: "/company_profile" });
                    }}
                  >
                    Profile
                  </button>
                  <div className={styles.profileMenuDivider} />
                  <button
                    type="button"
                    role="menuitem"
                    className={`${styles.profileMenuItem} ${styles.profileMenuDanger}`}
                    onClick={handleSignOut}
                  >
                    <LogOutIcon size={14} />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link to="/login" className={styles.loginLink}>Log in</Link>
              <Link to="/signup" className={styles.signupLink}>Get started</Link>
            </>
          )}
          <button id="menu-toggle" ref={menuButton} type="button" className={styles.menuButton} aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <CloseIcon size={20} /> : <MenuIcon size={20} />}</button>
        </div>
      </div>
      {menuOpen ? (
        <nav id="mobile-menu" className={styles.mobileMenu} aria-label="Mobile navigation">
          {navigation.map((item) => <PublicAnchor key={item.hash} hash={item.hash} onNavigate={() => setMenuOpen(false)}>{item.label}</PublicAnchor>)}
          <PublicAnchor hash="faq-section" onNavigate={() => setMenuOpen(false)}>Questions</PublicAnchor>
          <div className={styles.mobileActions}>
            {isAuthenticated && user ? (
              <>
                <button
                  type="button"
                  className={styles.mobileProfileAction}
                  onClick={() => { setMenuOpen(false); navigate({ to: dashboardPath }); }}
                >
                  <UserIcon size={16} />
                  Dashboard ({displayName})
                </button>
                <button
                  type="button"
                  className={styles.mobileProfileAction}
                  onClick={() => { setMenuOpen(false); navigate({ to: "/company_profile" }); }}
                >
                  Profile
                </button>
                <button
                  type="button"
                  className={`${styles.mobileProfileAction} ${styles.profileMenuDanger}`}
                  onClick={handleSignOut}
                >
                  <LogOutIcon size={15} />
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className={styles.mobileLogin} onClick={() => setMenuOpen(false)}>Log in</Link>
                <Link to="/signup" className={styles.mobileSignup} onClick={() => setMenuOpen(false)}>Create account</Link>
              </>
            )}
          </div>
          {isDev ? <div className={styles.developmentLinks}><span>Development previews</span><Link to="/checkoutdummy" onClick={() => setMenuOpen(false)}>Checkout preview</Link><a href="/preview.html" target="_blank" rel="noreferrer" onClick={() => setMenuOpen(false)}>Widget preview</a></div> : null}
        </nav>
      ) : null}
    </header>
  );
};

export default Navbar;
