import { FC, useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CheckIcon, RightArrowIcon } from "../../../../assets/icons";
import { useAuthStore } from "../../../../hooks";
import { showToast } from "../../../../utils";
import styles from "../../../../styles/integrationSuccess.module.css";

const IntegrationSuccess: FC = () => {
  const navigate = useNavigate();
  const { completeDashboardStep } = useAuthStore();
  const started = useRef(false);
  const redirectTimer = useRef<number | undefined>(undefined);
  const [isSaving, setIsSaving] = useState(true);
  const [failed, setFailed] = useState(false);

  const saveProgress = useCallback(async () => {
    window.clearTimeout(redirectTimer.current);
    setIsSaving(true);
    setFailed(false);
    try {
      await completeDashboardStep(3);
      setIsSaving(false);
      redirectTimer.current = window.setTimeout(
        () => navigate({ to: "/company-dashboard", replace: true }),
        1800,
      );
    } catch (error) {
      setIsSaving(false);
      setFailed(true);
      showToast(
        error instanceof Error
          ? error.message
          : "Could not save onboarding progress.",
        "error",
      );
    }
  }, [completeDashboardStep, navigate]);

  useEffect(() => {
    if (!started.current) {
      started.current = true;
      void saveProgress();
    }
    return () => window.clearTimeout(redirectTimer.current);
  }, [saveProgress]);

  const openDashboard = () => {
    window.clearTimeout(redirectTimer.current);
    navigate({ to: "/company-dashboard", replace: true });
  };

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-live="polite">
        <div className={styles.icon} aria-hidden="true">
          <CheckIcon size={34} color="currentColor" />
        </div>
        <h1 className={styles.title}>
          {failed ? "Onboarding progress was not saved" : "Connector setup saved"}
        </h1>
        <p className={styles.copy}>
          {failed
            ? "Your MCP URL is unchanged. Try saving onboarding progress again before opening the dashboard."
            : isSaving
              ? "Saving onboarding progress. This does not verify a connection in Claude, ChatGPT, Cursor, Gemini, or MCP Inspector."
              : "Your hosted MCP URL remains available. Confirm the connection inside each client where you added it."}
        </p>
        {failed ? (
          <button
            className={styles.button}
            type="button"
            onClick={() => void saveProgress()}
          >
            Try saving again
            <RightArrowIcon size={16} color="currentColor" />
          </button>
        ) : (
          <button
            className={styles.button}
            type="button"
            onClick={openDashboard}
            disabled={isSaving}
          >
            {isSaving ? "Saving progress" : "Open company dashboard"}
            <RightArrowIcon size={16} color="currentColor" />
          </button>
        )}
      </section>
    </main>
  );
};

export default IntegrationSuccess;
