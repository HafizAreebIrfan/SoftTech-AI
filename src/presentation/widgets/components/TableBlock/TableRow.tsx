import React from "react";
import { getFieldValue } from "../../../../utils/schema/getValue";
import { renderImage } from "../../helper/RenderImage";
import { renderArray } from "../../helper/RenderArray";
import { renderObject } from "../../helper/RenderObject";
import { renderStatus } from "../../helper/RenderStatus";
import { renderCurrency } from "../../helper/RenderCurrency";
import { renderDate } from "../../helper/RenderDate";
import { renderUrl } from "../../helper/RenderUrl";
import styles from "../../../../styles/tableblock.module.css";
import type { TableRowProps } from "../../../../interfaces/mcp/tableblock.interface";
import type { FieldSchema } from "../../../../domain/entities/GenericWidget";
import EyeIcon from "../../../../assets/icons/EyeIcon";
import TrashIcon from "../../../../assets/icons/TrashIcon";
import TrendingUpIcon from "../../../../assets/icons/TrendingUpIcon";
import TrendingDownIcon from "../../../../assets/icons/TrendingDownIcon";
import { PencilIcon } from "../../../../assets/icons/WorkspaceIcons";
import { MinusIcon } from "../../../../assets/icons/WidgetIcons";

/**
 * FINANCE CELL POLISH — shape-driven, generic across every company.
 * (a) Fields whose key/value reads as a *change* (delta/percent) render with
 *     a positive/negative tone and a sign arrow.
 * (b) Numeric fields whose *key* reads as money (price/amount/cost/value…)
 *     render through the shared currency formatter.
 * (c) Numeric series arrays (≥3 points) render as an inline sparkline.
 * Keyed only on key-name patterns and value shapes — never entity names.
 */
const FINANCE_CHANGE_KEY_RE = /(change|delta|gain|loss|pct|percent|variation)/i;
const FINANCE_MONEY_KEY_RE =
  /(price|amount|cost|value|total|balance|fee|fare|premium|revenue|paid|spent|volume|marketcap|capitalization)/i;
const PERCENT_VALUE_RE = /^[+-]?\d+(?:[.,]\d+)?\s*%$/;

const Sparkline: React.FC<{ values: number[] }> = ({ values }) => {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const width = 64;
  const height = 18;
  const points = values.map((v, i) => {
    const x = (i / (values.length - 1)) * (width - 3) + 1.5;
    const y = height - 3 - Math.round(((v - min) / range) * (height - 7));
    return `${x.toFixed(1)},${y}`;
  });
  const last = points[points.length - 1].split(",").map(Number);
  const rising = values[values.length - 1] >= values[0];
  const color = rising ? "var(--app-brand-emerald)" : "var(--app-error-badge-text)";
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={styles.sparklineCell}
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points.join(" ")}
      />
      <circle cx={last[0]} cy={last[1]} r="1.6" fill={color} />
    </svg>
  );
};

const formatTableCell = (val: unknown, field: FieldSchema): React.ReactNode => {
  if (val === null || val === undefined || val === "") {
    return "-";
  }

  if (field.type === "image") {
    return (
      <div className={styles.imageCellWrapper}>
        {renderImage(val, field.label)}
      </div>
    );
  }

  // Numeric series → inline sparkline (before generic array rendering).
  if (Array.isArray(val) && val.length >= 3 && val.every((n) => typeof n === "number" && isFinite(n))) {
    return <Sparkline values={val.map(Number)} />;
  }

  if (field.type === "currency") {
    return renderCurrency(val);
  }

  // Percent-change cell: tone derived from the value's own sign.
  if (
    (typeof val === "number" && FINANCE_CHANGE_KEY_RE.test(field.key)) ||
    (typeof val === "string" && PERCENT_VALUE_RE.test(String(val).trim()))
  ) {
    const num =
      typeof val === "number"
        ? val
        : parseFloat(String(val).replace("%", "").replace(",", "."));
    const percentText = typeof val === "number" ? `${val > 0 ? "+" : ""}${val}%` : String(val).trim();
    // Arrow only when the value itself carries a direction (explicit sign or
    // a change-keyed number); a bare "50%" stays neutral.
    const hasDirection =
      typeof val === "number"
        ? num !== 0 &&
          FINANCE_CHANGE_KEY_RE.test(field.key)
        : /^[+-]/.test(String(val).trim());
    const tone = !hasDirection ? "flat" : num > 0 ? "up" : "down";
    return (
      <span
        className={`${styles.financeCell} ${
          tone === "up"
            ? styles.financeUp
            : tone === "down"
              ? styles.financeDown
              : styles.financeFlat
        }`}
      >
        {tone === "up" ? <TrendingUpIcon size={12} /> : tone === "down" ? <TrendingDownIcon size={12} /> : <MinusIcon size={12} />}
        <span>{percentText}</span>
      </span>
    );
  }

  if (field.type === "status") {
    return renderStatus(val);
  }

  if (field.type === "date" || field.type === "datetime") {
    return renderDate(val, field.type === "datetime");
  }

  if (field.type === "url") {
    return renderUrl(val);
  }

  if (field.type === "array") {
    return renderArray(val);
  }

  if (field.type === "object") {
    return renderObject(val);
  }

  if (typeof val === "number") {
    // Money-shaped numeric keys render through the shared currency formatter.
    if (FINANCE_MONEY_KEY_RE.test(field.key)) {
      return (
        <span className={styles.financeCell}>{renderCurrency(val)}</span>
      );
    }
    return <span className={styles.financeCell}>{val.toLocaleString()}</span>;
  }

  if (typeof val === "boolean") {
    return val ? "Yes" : "No";
  }

  return String(val);
};

export interface TableRowPropsWithActions extends TableRowProps {
  showActions?: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
  onEdit?: (record: unknown) => void;
  onDelete?: (record: unknown) => void;
  onView?: (record: unknown) => void;
}

export const TableRow: React.FC<TableRowPropsWithActions> = ({
  record,
  fields,
  showActions = false,
  canUpdate = false,
  canDelete = false,
  onEdit,
  onDelete,
  onView,
}) => {
  if (!record || typeof record !== "object") {
    return null;
  }

  return (
    <tr className={styles.tr}>
      {fields.map((field) => {
        const val = getFieldValue(record, field);
        return (
          <td key={field.key} className={styles.td}>
            {formatTableCell(val, field)}
          </td>
        );
      })}

      {showActions && (
        <td className={styles.td}>
          <div className={styles.actionsCell}>
            <button
              type="button"
              className={styles.actionBtn}
              title="View Details"
              aria-label="View Details"
              onClick={() => onView?.(record)}
            >
              <EyeIcon size={16} />
            </button>
            {canUpdate && (
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.editBtn}`}
                title="Edit"
                aria-label="Edit"
                onClick={() => onEdit?.(record)}
              >
                <PencilIcon size={16} />
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.deleteBtn}`}
                title="Delete"
                aria-label="Delete"
                onClick={() => onDelete?.(record)}
              >
                <TrashIcon size={16} />
              </button>
            )}
          </div>
        </td>
      )}
    </tr>
  );
};
