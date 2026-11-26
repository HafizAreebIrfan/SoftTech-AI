import BoltIcon from "../../../../assets/icons/BoltIcon";
import CheckIcon from "../../../../assets/icons/CheckIcon";
import { FileJsonIcon } from "../../../../assets/icons/WorkspaceIcons";
import styles from "../../../../styles/pipelineDiagram.module.css";

export function PipelineDiagram() {
  return (
    <div className={styles.diagram} data-pipeline aria-label="An API request passes through SoftTech AI and returns a result to the assistant">
      <div data-pipeline-node="api" className={styles.node}>
        <span className={styles.nodeIcon}><FileJsonIcon size={20} /></span>
        <div><strong>Your existing APIs</strong><span>Products, tickets, documents</span></div>
      </div>
      <div className={styles.connector} aria-hidden="true"><span data-pipeline-line="input" className={styles.line} /><span data-pipeline-packet="input" className={styles.packet} /><span className={styles.connectorLabel}>Defined request</span></div>
      <div data-pipeline-node="gateway" className={`${styles.node} ${styles.gateway}`}>
        <span className={styles.nodeIcon}><BoltIcon size={23} /></span>
        <div><strong>SoftTech AI</strong><span>Inputs, authentication, tool mapping</span></div>
        <span data-pipeline-halo className={styles.halo} aria-hidden="true" />
      </div>
      <div className={styles.connector} aria-hidden="true"><span data-pipeline-line="output" className={styles.line} /><span data-pipeline-packet="output" className={styles.packet} /><span className={styles.connectorLabel}>Structured result</span></div>
      <div data-pipeline-node="assistant" className={styles.node}>
        <span className={styles.nodeIcon}><CheckIcon size={20} /></span>
        <div><strong>Your AI assistant</strong><span data-pipeline-result>Read the result. Take the next step.</span></div>
      </div>
      <p className={styles.caption}>Illustrated data flow. Your API permissions still apply.</p>
    </div>
  );
}
