import { useNavigate } from "@tanstack/react-router";
import { useAuthStore } from "../../../../infrastructure/store/authStore";
import { PlanSelectionFlow } from "../../../components/plans/PlanSelectionFlow";
import styles from "../../../../styles/Upgrade.upgrade.module.css";

export interface UpgradeProps {
  isEmbeddedInDashboard?: boolean;
  onGoBack?: () => void;
}

export default function Upgrade({ isEmbeddedInDashboard = false, onGoBack }: UpgradeProps) {
  const navigate = useNavigate();
  const companyId = useAuthStore((state) => state.user?.id || "");
  const handleGoBack = () => {
    if (onGoBack) {
      onGoBack();
      return;
    }
    void navigate({ to: "/company-dashboard" });
  };

  return <section className={`${styles.page} ${isEmbeddedInDashboard ? styles.embedded : ""}`}>
    <PlanSelectionFlow key={companyId} context="company" onBack={handleGoBack} />
  </section>;
}
