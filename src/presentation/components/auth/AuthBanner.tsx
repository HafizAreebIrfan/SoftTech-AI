import { useState } from "react";
import BoltIcon from "../../../assets/icons/BoltIcon";
import CheckIcon from "../../../assets/icons/CheckIcon";
import { FileJsonIcon } from "../../../assets/icons/WorkspaceIcons";
import dashboardLight from "../../../assets/images/dashboard-light.png";
import dashboardDark from "../../../assets/images/dashboard-dark.png";
import { useThemeStore } from "../../../infrastructure/store/themeStore";
import { BrandPanel } from "../common/BrandPanel";
import type { AuthBannerProps } from "../../../interfaces/auth/authBanner.interface";
import styles from "../../../styles/authBanner.module.css";

const copy = {
  signup: { title: "Give your APIs a place in the conversation.", description: "Bring your existing backend. Configure the tools, check the responses, and connect your assistant." },
  login: { title: "Your tools, ready for the next request.", description: "Return to your workspace to manage APIs, preview results, and keep your connections in one place." },
  recovery: { title: "Your workspace will be here.", description: "Reset your password and return to your APIs, tool settings, and connections." },
};

export function AuthBanner({ variant = "signup" }: AuthBannerProps) {
  const isDark = useThemeStore((state) => state.isDark);
  const [imageFailed, setImageFailed] = useState(false);
  const text = copy[variant];
  return (
    <aside className={styles.aside} aria-label="SoftTech AI platform overview">
      <BrandPanel className={styles.panel}>
        <div className={styles.brand}><BoltIcon size={21} /><span>One workspace. Your APIs.</span></div>
        <div className={styles.intro}><h2>{text.title}</h2><p>{text.description}</p></div>
        <div className={styles.preview}>
          <div className={styles.previewHeader}><span><FileJsonIcon size={16} /> {variant === "recovery" ? "Workspace preview" : "From request to result"}</span><span className={styles.sampleLabel}>Illustration</span></div>
          {variant === "recovery" && !imageFailed ? <div className={styles.dashboardImage}><img src={isDark ? dashboardDark : dashboardLight} width={1440} height={1024} alt="Illustrative dashboard layout, not live workspace data" onError={() => setImageFailed(true)} /></div> : <div className={styles.requestPreview}><div className={styles.requestRow}><span>GET</span><code>/tickets</code><span>Registered tool</span></div><div className={styles.requestRow}><span>GET</span><code>/products</code><span>Registered tool</span></div><div className={styles.requestRow}><span>GET</span><code>/pages</code><span>Registered tool</span></div><div className={styles.sampleResult}><span className={styles.resultMark}><BoltIcon size={16} /></span><div><span>Show the launch checklist.</span><strong>Launch checklist</strong><p>A readable document, returned by your API.</p></div></div></div>}
          <p className={styles.previewCaption}>Sample presentation only. Your workspace shows your configured data.</p>
        </div>
        <div className={styles.footer}><span><CheckIcon size={16} /> Import, configure, test, connect</span><p>Claude · Cursor · Claude Code · Gemini</p><small>OpenAI draft preparation is a separate step.</small></div>
      </BrandPanel>
    </aside>
  );
}
