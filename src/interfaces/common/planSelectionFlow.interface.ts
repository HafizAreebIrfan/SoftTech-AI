export interface PlanSelectionFlowProps {
  context: "company" | "onboarding";
  onComplete?: () => Promise<void> | void;
  onBack?: () => void;
}
