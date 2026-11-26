import { useNavigate } from "@tanstack/react-router";
import { LeftArrowIcon as ArrowLeft, RightArrowIcon as ArrowRight } from "../../../../assets/icons";
import { McpConnections } from "../../../components/integrations/McpConnections";
import ui from "../../../../styles/workspace.module.css";
import styles from "../../../../styles/deployment.module.css";

export default function Deployment({ isEmbeddedInDashboard = false }: { isEmbeddedInDashboard?: boolean }) {
  const navigate = useNavigate();
  return <div className={styles.page}>
    <McpConnections />
    <footer className={styles.footer}>
      <button type="button" className={ui.button} onClick={() => navigate({ to: isEmbeddedInDashboard ? "/onboarding_dashboard/plans" : "/plans" })}><ArrowLeft size={15} />Back to plans</button>
      <button type="button" className={ui.primary} onClick={() => navigate({ to: "/deployment_in_progress" })}>Finish setup<ArrowRight size={15} /></button>
    </footer>
  </div>;
}
