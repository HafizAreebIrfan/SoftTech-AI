import { useRef } from "react";
import { Outlet } from "@tanstack/react-router";
import Navbar from "../components/common/navbar";
import Footer from "../components/common/footer";
import { usePublicScroll } from "../../hooks/usePublicScroll";
import styles from "../../styles/publiclayout.module.css";

const PublicLayout = () => {
  const wrapper = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  usePublicScroll(wrapper, content);

  return (
    <div className={styles.layout}>
      <Navbar />
      <div ref={wrapper} id="public-scroll-wrapper" className={styles.scrollWrapper}>
        <div ref={content} id="public-scroll-content" className={styles.scrollContent}>
          <div className={styles.contentWrapper}><Outlet /></div>
          <Footer />
        </div>
      </div>
    </div>
  );
};

export default PublicLayout;
