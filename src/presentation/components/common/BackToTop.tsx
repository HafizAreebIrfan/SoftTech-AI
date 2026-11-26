import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import ChevronUpIcon from "../../../assets/icons/ChevronUpIcon";
import { scrollPublicPage } from "../../../utils/publicScroll";
import styles from "../../../styles/home.module.css";

export function BackToTop() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const update = () => setVisible(window.scrollY > 600);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  if (!visible || typeof document === "undefined") return null;
  return createPortal(<button type="button" className={styles.scrollToTop} aria-label="Back to top" onClick={() => scrollPublicPage(0)}><ChevronUpIcon size={20} /></button>, document.body);
}
