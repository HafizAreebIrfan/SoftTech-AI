import viewStyles from "../../../../styles/ServiceUnavailable.presentation.module.css";
import React, { FC } from "react";
import { useThemeStore } from "../../../../infrastructure/store/themeStore";
import styles from "../../../../styles/serviceunavailable.module.css";

const ServiceUnavailable: FC = () => {
  const { colors } = useThemeStore();

  return (
    <div className={[styles.container, viewStyles.surface1].filter(Boolean).join(" ")} >
      <div className={styles.content}>
        <h1 className={[styles.errorCode, viewStyles.heading2].filter(Boolean).join(" ")} >503</h1>
        <h2 className={[styles.title, viewStyles.heading3].filter(Boolean).join(" ")} >Core Overload</h2>
        <p className={[styles.description, viewStyles.paragraph4].filter(Boolean).join(" ")} >
          Our neural grid is currently undergoing maintenance or experiencing heavy solar flare activity. Please check back shortly.
        </p>
        <button
          onClick={() => {
            window.location.href = "/";
          }}
          className={[styles.btn, viewStyles.button5].filter(Boolean).join(" ")}

        >
          Re-establish Connection
        </button>
      </div>
    </div>
  );
};

export default ServiceUnavailable;
