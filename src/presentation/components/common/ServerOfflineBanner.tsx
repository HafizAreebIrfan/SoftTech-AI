import { useEffect, useState, type FC } from "react";
import { AlertCircleIcon, RefreshIcon } from "../../../assets/icons";
import { probeServerHealth } from "../../../adapters/api/httpClient";
import { useErrorStore } from "../../../infrastructure/store/errorStore";
import styles from "../../../styles/serverOfflineBanner.module.css";

export const ServerOfflineBanner: FC = () => {
  const isServerOffline = useErrorStore((state) => state.isServerOffline);
  const message = useErrorStore((state) => state.serverOfflineMessage);
  const [checking, setChecking] = useState(false);

  const retry = async () => {
    if (checking) return;
    setChecking(true);
    try {
      await probeServerHealth();
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    if (!isServerOffline) return;
    const timer = window.setInterval(() => {
      void probeServerHealth();
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [isServerOffline]);

  if (!isServerOffline) return null;

  return (
    <div className={styles.banner} role="alert" aria-live="assertive">
      <div className={styles.content}>
        <AlertCircleIcon size={18} />
        <p className={styles.message}>{message}</p>
      </div>
      <button type="button" className={styles.retryBtn} disabled={checking} onClick={retry}>
        <RefreshIcon size={14} />
        {checking ? "Checking…" : "Retry connection"}
      </button>
    </div>
  );
};
