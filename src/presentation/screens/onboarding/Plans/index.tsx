import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { companySnapshotKey } from "../../../../hooks/useCompanySnapshot";
import { useAuthStore } from "../../../../infrastructure/store/authStore";
import { PlanSelectionFlow } from "../../../components/plans/PlanSelectionFlow";
import styles from "../../../../styles/plans.module.css";

export default function Plans({ isEmbeddedInDashboard = false }: { isEmbeddedInDashboard?: boolean }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const companyId = useAuthStore((state) => state.user?.id || "");
  const completeDashboardStep = useAuthStore((state) => state.completeDashboardStep);
  const complete = async () => {
    await completeDashboardStep(2);
    if (useAuthStore.getState().user?.id !== companyId) return;
    await queryClient.invalidateQueries({ queryKey: companySnapshotKey(companyId) });
    if (useAuthStore.getState().user?.id !== companyId) return;
    await navigate({ to: isEmbeddedInDashboard ? "/onboarding_dashboard/deploy" : "/deployment" });
  };

  return <section className={`${styles.page} ${isEmbeddedInDashboard ? styles.embedded : ""}`}>
    <PlanSelectionFlow
      key={companyId}
      context="onboarding"
      onComplete={complete}
      onBack={() => navigate({ to: isEmbeddedInDashboard ? "/onboarding_dashboard/mcp" : "/mcp_simulation" })}
    />
  </section>;
}
