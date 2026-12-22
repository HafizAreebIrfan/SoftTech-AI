import { useEffect, useRef, useState, type FC } from "react";
import { AlertCircleIcon, RefreshIcon } from "../../../assets/icons";
import { probeServerHealth } from "../../../adapters/api/httpClient";
import { useErrorStore } from "../../../infrastructure/store/errorStore";
import styles from "../../../styles/serverOfflineBanner.module.css";

const MAX_AUTOMATIC_PROBES = 3;
const AUTOMATIC_PROBE_INTERVAL_MS = 10_000;

export const ServerOfflineBanner: FC = () => {
  const isServerOffline = useErrorStore((state) => state.isServerOffline);
  const message = useErrorStore((state) => state.serverOfflineMessage);
  const [checking, setChecking] = useState(false);
  const automaticProbeCount = useRef(0);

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
    if (!isServerOffline) {
      automaticProbeCount.current = 0;
      return;
    }

    let cancelled = false;
    let timer: number | undefined;

    const scheduleProbe = () => {
      if (
        cancelled ||
        automaticProbeCount.current >= MAX_AUTOMATIC_PROBES
      ) {
        return;
      }

      timer = window.setTimeout(async () => {
        automaticProbeCount.current += 1;
        const isOnline = await probeServerHealth();
        if (!cancelled && !isOnline) scheduleProbe();
      }, AUTOMATIC_PROBE_INTERVAL_MS);
    };

    scheduleProbe();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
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
