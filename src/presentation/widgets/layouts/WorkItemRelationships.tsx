import { useId } from "react";
import type { SemanticField } from "../../../domain/widgets/recordSemantics";
import { readWorkItemRelationships, workItemStatusTone } from "../../../domain/widgets/workItemRelationships";
import { CircleIcon, FlagIcon } from "../../../assets/icons/WidgetIcons";
import ListIcon from "../../../assets/icons/ListIcon";
import { ExternalLinkIcon } from "../../../assets/icons/WorkspaceIcons";
import { openExternalUrl } from "../../../utils/mcp/mcpAppBridge";
import styles from "../../../styles/semanticRecords.module.css";

export function WorkItemStatus({ status }: { status: string }) {
  return <span className={styles.ticketStatus} data-tone={workItemStatusTone(status)}><CircleIcon size={8} aria-hidden="true" />{status}</span>;
}

export function WorkItemRelationships({ record, fields, identifier, open }: { record: unknown; fields: SemanticField[]; identifier?: string | null; open: boolean }) {
  const { parent, linked } = readWorkItemRelationships(record, fields, identifier);
  const breakdownId = useId();
  const statuses = new Map<string, { label: string; count: number }>();
  for (const { status } of linked) {
    if (!status) continue;
    const key = status.toLowerCase();
    const entry = statuses.get(key);
    if (entry) entry.count++;
    else statuses.set(key, { label: status, count: 1 });
  }
  const renderReference = (item: typeof linked[number]) => item.href
    ? <a className={styles.relationLink} href={item.href} target="_blank" rel="noopener noreferrer" onClick={(event) => { event.preventDefault(); openExternalUrl(item.href!); }}>
        {item.identifier && <span className={styles.relationKey}>{item.identifier}</span>}
        {item.title && <span>{item.title}</span>}
        <ExternalLinkIcon size={13} aria-hidden="true" />
      </a>
    : <span className={styles.relationText}>{item.identifier && <span className={styles.relationKey}>{item.identifier}</span>}{item.title && <span>{item.title}</span>}</span>;

  if (!parent && !linked.length) return null;
  return <div className={styles.ticketRelationships}>
    {parent && <div className={styles.parentTicket}><span>Parent work item</span>{renderReference(parent)}</div>}
    {linked.length > 0 && <details className={styles.linkedTicketPanel} open={open || undefined}>
      <summary><ListIcon size={16} />Linked work items<span className={styles.relationCount}>{linked.length}</span></summary>
      <ul className={styles.linkedTicketList} aria-label="Linked work items">
        {linked.map((item, index) => <li key={`${item.identifier || item.title}:${index}`}>
          {renderReference(item)}
          <div className={styles.linkedTicketFacts}>
            {item.priority && <span><FlagIcon size={13} aria-hidden="true" />{item.priority}</span>}
            {item.status && <WorkItemStatus status={item.status} />}
          </div>
        </li>)}
      </ul>
      {statuses.size > 0 && <section className={styles.ticketBreakdown} aria-labelledby={breakdownId}>
        <h3 id={breakdownId}>Linked item statuses</h3>
        <ul>{[...statuses.values()].map(({ label, count }) => <li key={label}><WorkItemStatus status={label} /><strong>{count}</strong></li>)}</ul>
      </section>}
    </details>}
  </div>;
}
