import { RefreshIcon as RefreshCw } from "../../../assets/icons";
import { DashboardSkeleton } from "../common/DashboardSkeleton";
import styles from "../../../styles/workspace.module.css";
import type { CompanyDataStateProps } from "../../../interfaces/common/companyWorkspace.interface";

export function CompanyDataState({
  loading,
  error,
  onRetry,
}: CompanyDataStateProps) {
  if (loading) return <DashboardSkeleton label="Loading saved company data" />;
  return (
    <section
      className={`${styles.panel} ${styles.empty}`}
      aria-live="polite"
      aria-busy={loading}
    >
      <h2>
        {loading
          ? "Loading saved configuration"
          : "Company data is unavailable"}
      </h2>
      <p>
        {loading
          ? "Retrieving this workspace from the server."
          : error instanceof Error
            ? error.message
            : "The company record could not be loaded."}
      </p>
      {!loading && (
        <button className={styles.button} type="button" onClick={onRetry}>
          <RefreshCw size={15} />
          Retry
        </button>
      )}
    </section>
  );
}
