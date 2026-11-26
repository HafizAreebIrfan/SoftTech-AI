import viewStyles from "../../../../styles/NotFound.presentation.module.css";
import React, { FC } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useThemeStore } from "../../../../infrastructure/store/themeStore";
import styles from "../../../../styles/notfound.module.css";

const NotFound: FC = () => {
  const navigate = useNavigate();
  const { colors } = useThemeStore();

  return (
    <div className={[styles.container, viewStyles.surface1].filter(Boolean).join(" ")} >
      <div className={styles.glow} />
      <div className={styles.content}>
        <h1 className={[styles.errorCode, viewStyles.heading2].filter(Boolean).join(" ")} >404</h1>
        <h2 className={[styles.title, viewStyles.heading3].filter(Boolean).join(" ")} >Lost in Deep Space</h2>
        <p className={[styles.description, viewStyles.paragraph4].filter(Boolean).join(" ")} >
          The cosmic coordinates you requested do not exist. You may have mistyped the URL or the page has been moved to a different nebula.
        </p>
        <button
          onClick={() => navigate({ to: "/" })}
          className={[styles.btn, viewStyles.button5].filter(Boolean).join(" ")}

        >
          Return to Orbit
        </button>
      </div>
    </div>
  );
};

export default NotFound;
