import { Outlet, useNavigate, useLocation } from "@tanstack/react-router";
import { useThemeStore } from "../../../../infrastructure/store/themeStore";
import SunIcon from "../../../../assets/icons/SunIcon";
import MoonIcon from "../../../../assets/icons/MoonIcon";
import BoltIcon from "../../../../assets/icons/BoltIcon";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AuthBanner } from "../../../components/auth/AuthBanner";
import styles from "../../../../styles/forgotpassword.module.css";

const ForgotPassword = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isDark = useThemeStore((state) => state.isDark);
  const toggleTheme = useThemeStore((state) => state.toggleTheme);
  const reducedMotion = useReducedMotion();
  const forgotStep = location.pathname.endsWith("/step2") ? 2 : location.pathname.endsWith("/step3") ? 3 : 1;
  const visualIndex = forgotStep - 1;

  return (
    <div className={styles.pageContainer}>
      <main className={styles.formColumn}>
        <header className={styles.pageHeader}>
          <button type="button" className={styles.brandButton} onClick={() => navigate({ to: "/" })} aria-label="Go to SoftTech AI home"><span className={styles.brandMark} aria-hidden="true"><BoltIcon size={21} /></span><span className={styles.brandText}>SoftTech AI</span></button>
          <button type="button" onClick={toggleTheme} className={styles.themeButton} aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"} aria-pressed={isDark}>{isDark ? <SunIcon size={18} /> : <MoonIcon size={18} />}</button>
        </header>
        <div className={styles.formArea}><div className={styles.formContent}><AnimatePresence mode="wait"><motion.div key={visualIndex} initial={reducedMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reducedMotion ? 0 : -12 }} transition={{ duration: reducedMotion ? 0 : 0.3 }}><Outlet /></motion.div></AnimatePresence></div></div>
        <div className={styles.progressDots} aria-label={`Password recovery step ${forgotStep} of 3`}>{[0, 1, 2].map((dot) => <span key={dot} className={`${styles.paginationDot} ${visualIndex === dot ? styles.paginationDotActive : ""}`} aria-hidden="true" />)}</div>
      </main>
      <AuthBanner variant="recovery" />
    </div>
  );
};

export default ForgotPassword;
