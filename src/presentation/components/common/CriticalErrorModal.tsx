import viewStyles from "../../../styles/CriticalErrorModal.presentation.module.css";
import React, { FC } from "react";
import { useErrorStore } from "../../../infrastructure/store/errorStore";
import { useThemeStore } from "../../../infrastructure/store/themeStore";
import { RefreshIcon, XMarkIcon, ShieldLockIcon } from "../../../assets/icons";

export const CriticalErrorModal: FC = () => {
  const { error, clearError } = useErrorStore();
  const { colors } = useThemeStore();

  if (!error) return null;

  const handleRetry = () => {
    if (error.onRetry) {
      error.onRetry();
    } else {
      window.location.reload();
    }
    clearError();
  };

  const getStatusLabel = (status: number) => {
    switch (status) {
      case 503:
        return "503 Service Unavailable";
      case 500:
        return "500 Internal Server Error";
      case 403:
        return "403 Access Forbidden";
      case 401:
        return "401 Session Expired / Unauthorized";
      case 404:
        return "404 Resource Not Found";
      default:
        return `${status} Critical Error`;
    }
  };

  return (
    <div
      className={viewStyles.layout1}
    >
      <div
        className={viewStyles.layout2}
      >
        <button
          type="button"
          onClick={clearError}
          className={viewStyles.button3}
          title="Dismiss dialog"
        >
          <XMarkIcon size={18} color={colors.TextBody} />
        </button>

        <div className={viewStyles.layout4} >
          <div
            className={viewStyles.layout5}
          >
            <ShieldLockIcon size={22} color={colors.WarningText || "#ef4444"} />
          </div>
          <div>
            <span
              className={viewStyles.text6}
            >
              {getStatusLabel(error.status)}
            </span>
            <h3
              className={viewStyles.heading7}
            >
              {error.title || "Critical System Notice"}
            </h3>
          </div>
        </div>

        <p
          className={viewStyles.paragraph8}
        >
          {error.message ||
            "An unexpected server communication issue occurred. You can retry the operation or dismiss to stay on the page."}
        </p>

        <div
          className={viewStyles.layout9}
        >
          <button
            type="button"
            onClick={clearError}
            className={viewStyles.button10}
          >
            Dismiss & Keep Page
          </button>
          <button
            type="button"
            onClick={handleRetry}
            className={viewStyles.button11}
          >
            <RefreshIcon size={14} color="#ffffff" />
            <span>Retry Connection</span>
          </button>
        </div>
      </div>
    </div>
  );
};
