import { FC } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CheckIcon, RightArrowIcon } from "../../../../assets/icons";
import { useAuthStore } from "../../../../hooks";
import { env } from "../../../../infrastructure/config/env";
import styles from "../../../../styles/setupComplete.module.css";

const DeploymentInProgress: FC = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const baseUrl = env.isDev ? env.apiBaseUrlLocal : env.apiBaseUrl;
  const slug =
    user?.mcpSlug ||
    user?.name?.toLowerCase().replace(/[^a-z0-9]/g, "") ||
    "gateway";
  const mcpUrl = `${baseUrl.replace(/\/+$/, "")}/mcp/${encodeURIComponent(slug)}`;

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="setup-finished-title">
        <div className={styles.icon} aria-hidden="true">
          <CheckIcon size={28} color="currentColor" />
        </div>
        <p className={styles.kicker}>Connector setup</p>
        <h1 className={styles.title} id="setup-finished-title">
          Setup instructions finished
        </h1>
        <p className={styles.copy}>
          SoftTech AI has not simulated a deployment or verified a third-party
          client connection. Your hosted MCP URL is ready to paste; each client
          confirms its own connection after you save it there.
        </p>
        <div className={styles.summary}>
          <span>Universal MCP server URL</span>
          <code>{mcpUrl}</code>
        </div>
        <button
          type="button"
          className={styles.button}
          onClick={() =>
            navigate({ to: "/integration-success", replace: true })
          }
        >
          Save onboarding progress
          <RightArrowIcon size={15} color="currentColor" />
        </button>
      </section>
    </main>
  );
};

export default DeploymentInProgress;
