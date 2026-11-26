import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import BoltIcon from "../../../assets/icons/BoltIcon";
import CloseIcon from "../../../assets/icons/CloseIcon";
import MenuIcon from "../../../assets/icons/MenuIcon";
import MoonIcon from "../../../assets/icons/MoonIcon";
import SunIcon from "../../../assets/icons/SunIcon";
import { useThemeStore } from "../../../infrastructure/store/themeStore";
import { PublicAnchor } from "./PublicAnchor";
import styles from "../../../styles/navbar.module.css";

const navigation = [
  { label: "Product", hash: "features-section" },
  { label: "How it works", hash: "scroll-track" },
  { label: "Use cases", hash: "industry-stack-section" },
  { label: "Pricing", hash: "pricing-section" },
] as const;

const Navbar = () => {
  const isDark = useThemeStore((state) => state.isDark);
  const toggleTheme = useThemeStore((state) => state.toggleTheme);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const isDev = import.meta.env.DEV;

  useEffect(() => {
    const globalNavbar = document.getElementById("top-navbar");
    if (!globalNavbar) return;
    const wasHidden = globalNavbar.hidden;
    globalNavbar.hidden = true;
    return () => { globalNavbar.hidden = wasHidden; };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    const desktop = window.matchMedia?.("(min-width: 1040px)");
    const closeOnDesktop = () => { if (desktop?.matches) setMenuOpen(false); };
    document.addEventListener("keydown", handleKey);
    desktop?.addEventListener("change", closeOnDesktop);
    return () => {
      document.removeEventListener("keydown", handleKey);
      desktop?.removeEventListener("change", closeOnDesktop);
    };
  }, [menuOpen]);

  return (
    <header className={styles.navbar}>
      <a className={styles.skipLink} href="#main-content">Skip to content</a>
      <div className={styles.navbarContainer}>
        <Link to="/" className={styles.brand} aria-label="SoftTech AI home" onClick={() => setMenuOpen(false)}><span className={styles.brandMark} aria-hidden="true"><BoltIcon size={22} /></span><span>SoftTech AI</span></Link>
        <nav className={styles.navLinks} aria-label="Main navigation">{navigation.map((item) => <PublicAnchor key={item.hash} hash={item.hash} className={styles.navLink}>{item.label}</PublicAnchor>)}</nav>
        <div className={styles.navActions}>
          <button id="theme-toggle" type="button" className={styles.iconButton} onClick={toggleTheme} aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}>{isDark ? <SunIcon size={18} /> : <MoonIcon size={18} />}</button>
          <Link to="/login" className={styles.loginLink}>Log in</Link>
          <Link to="/signup" className={styles.signupLink}>Get started</Link>
          <button id="menu-toggle" ref={menuButton} type="button" className={styles.menuButton} aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <CloseIcon size={20} /> : <MenuIcon size={20} />}</button>
        </div>
      </div>
      {menuOpen ? <nav id="mobile-menu" className={styles.mobileMenu} aria-label="Mobile navigation">{navigation.map((item) => <PublicAnchor key={item.hash} hash={item.hash} onNavigate={() => setMenuOpen(false)}>{item.label}</PublicAnchor>)}<PublicAnchor hash="faq-section" onNavigate={() => setMenuOpen(false)}>Questions</PublicAnchor><div className={styles.mobileActions}><Link to="/login" className={styles.mobileLogin} onClick={() => setMenuOpen(false)}>Log in</Link><Link to="/signup" className={styles.mobileSignup} onClick={() => setMenuOpen(false)}>Create account</Link></div>{isDev ? <div className={styles.developmentLinks}><span>Development previews</span><Link to="/checkoutdummy" onClick={() => setMenuOpen(false)}>Checkout preview</Link><a href="/preview.html" target="_blank" rel="noreferrer" onClick={() => setMenuOpen(false)}>Widget preview</a></div> : null}</nav> : null}
    </header>
  );
};

export default Navbar;
