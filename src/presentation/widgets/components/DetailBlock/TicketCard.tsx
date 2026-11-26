import viewStyles from "../../../../styles/TicketCard.presentation.module.css";
import React from "react";
import styles from "../../../../styles/detailblock.module.css";
import UserIcon from "../../../../assets/icons/UserIcon";
import { CalendarIcon, ClockIcon, FlagIcon, IdCardIcon } from "../../../../assets/icons/WidgetIcons";

/**
 * WORK-ITEM DETAIL TEMPLATE — Atlassian/issue-tracker style card.
 *
 * Purely presentational: every value is pre-resolved by the parent
 * (DetailBlock) through shape detection on the record itself. Renders a
 * classic tracker card: KEY chip + issue-type badge, summary headline,
 * status/priority pills, assignee/due-date/reporter meta grid, description
 * body, and label chips. Uses the same theme variables as the rest of the
 * detail screen (no hardcoded palette beyond semantic status tones).
 */

import type { TicketCardProps } from "../../../../interfaces/mcp/ticketCard.interface";

const initialsOf = (name: string): string =>
  name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

const formatDate = (iso: string): string => {
  const d = new Date(iso.length > 10 ? iso.split("T")[0] : iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

export const renderPriorityLabel = (v?: any): string | null => {
  if (!v) return null;
  if (typeof v === "object" && !Array.isArray(v))
    return String(v.name ?? v.label ?? "").trim() || null;
  const s = String(v).trim();
  return s || null;
};

const TicketCard: React.FC<TicketCardProps> = ({ info }) => (
  <div className={styles.ticketCard}>
    {/* Top bar: KEY + issue type */}
    {(info.key || info.typeName) && (
      <div className={styles.ticketTopBar}>
        {info.key && <span className={styles.ticketKeyChip}>{info.key}</span>}
        {info.typeName && (
          <span className={styles.ticketTypeBadge}>
            {info.typeIconUrl && (
              <img
                src={info.typeIconUrl}
                alt=""
                className={styles.ticketTypeIcon}
                onError={(e) => {
                  e.currentTarget.classList.add(viewStyles.hiddenImage);
                }}
              />
            )}
            <span>{info.typeName}</span>
          </span>
        )}
      </div>
    )}

    {/* Summary headline */}
    <h1 className={styles.ticketSummary}>{info.summary || "Untitled item"}</h1>

    {/* Status + priority pills */}
    {(info.status || info.priority) && (
      <div className={styles.ticketPills}>
        {info.status && (
          <span
            className={styles.ticketStatusPill}
            data-tone={info.statusTone}
          >
            {info.status}
          </span>
        )}
        {info.priority && (
          <span
            className={styles.ticketPriority}
            data-tone={info.priorityTone}
          >
            <FlagIcon size={12} className={viewStyles.element1} />
            <span>{info.priority}</span>
          </span>
        )}
      </div>
    )}

    {/* Meta grid: assignee / due / reporter / created / updated */}
    <div className={styles.ticketMetaGrid}>
      <div className={styles.ticketMetaItem}>
        <span className={styles.ticketMetaLabel}><UserIcon size={12} /> Assignee</span>
        <span
          className={styles.ticketMetaValue}
          data-unassigned={!info.assigneeName || undefined}
        >
          {info.assigneeAvatarUrl ? (
            <img
              src={info.assigneeAvatarUrl}
              alt=""
              className={styles.ticketAvatar}
              onError={(e) => {
                e.currentTarget.classList.add(viewStyles.hiddenImage);
              }}
            />
          ) : info.assigneeName ? (
            <span className={styles.ticketAvatar}>
              {initialsOf(info.assigneeName)}
            </span>
          ) : null}
          <span>{info.assigneeName || "Unassigned"}</span>
        </span>
      </div>

      {info.dueDate && (
        <div className={styles.ticketMetaItem}>
          <span className={styles.ticketMetaLabel}>
            <CalendarIcon size={12} /> {info.dueOverdue ? "Due date (overdue)" : "Due date"}
          </span>
          <span
            className={styles.ticketMetaValue}
            data-overdue={info.dueOverdue ? "true" : "false"}
          >
            {formatDate(info.dueDate)}
          </span>
        </div>
      )}

      {info.reporterName && (
        <div className={styles.ticketMetaItem}>
          <span className={styles.ticketMetaLabel}><IdCardIcon size={12} /> Reporter</span>
          <span className={styles.ticketMetaValue}>{info.reporterName}</span>
        </div>
      )}

      {info.createdLabel && (
        <div className={styles.ticketMetaItem}>
          <span className={styles.ticketMetaLabel}><ClockIcon size={12} /> Created</span>
          <span className={styles.ticketMetaValue}>{info.createdLabel}</span>
        </div>
      )}
    </div>

    {/* Remaining record facets (project, project key, custom fields…) */}
    {info.extraSpecs.length > 0 && (
      <div className={styles.section}>
        <h3 className={styles.sectionTitle}>Details</h3>
        <div className={styles.specsGrid}>
          {info.extraSpecs.map((s, idx) => (
            <div key={`tspec-${idx}`} className={styles.specBox}>
              <div className={styles.specContent}>
                <span className={styles.specLabel}>{s.label}</span>
                <span className={styles.specValue}>{s.value}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    )}

    {/* Labels */}
    {info.labels.length > 0 && (
      <div className={styles.section}>
        <h3 className={styles.sectionTitle}>Labels</h3>
        <div className={styles.ticketLabels}>
          {info.labels.map((lb, idx) => (
            <span key={`tlabel-${idx}`} className={styles.ticketLabelChip}>
              {lb}
            </span>
          ))}
        </div>
      </div>
    )}
  </div>
);

export default TicketCard;
