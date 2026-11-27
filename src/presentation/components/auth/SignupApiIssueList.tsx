import type { SignupApiIssueListProps } from "../../../interfaces/auth/signupRecovery.interface";
import styles from "../../../styles/signupApiRecovery.module.css";

function endpointPath(endpoint: string) {
  try {
    return new URL(endpoint).pathname.replace(/%7B/gi, "{").replace(/%7D/gi, "}");
  } catch {
    return "";
  }
}

export function SignupApiIssueList({ issues, apis, onSelect }: SignupApiIssueListProps) {
  if (!issues.length) return null;
  return <ul className={styles.issueList}>
    {issues.map(({ apiIndex, message }) => {
      const api = apis[apiIndex];
      const name = api?.apiName?.trim();
      const path = api && endpointPath(api.apiEndpoint);
      return <li className={styles.issue} key={apiIndex}>
        <div className={styles.issueContent}>
          <strong>API #{apiIndex + 1}{name ? ` — ${name}` : ""}</strong>
          {path && <code>{api.apiMethod} {path}</code>}
          <p>{message}</p>
        </div>
        <button type="button" className={styles.editApi} onClick={() => onSelect(apiIndex)}>Edit API #{apiIndex + 1}</button>
      </li>;
    })}
  </ul>;
}
