import type { SemanticRecordsProps } from "../../../interfaces/mcp/semanticRecordsLayout.interface";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { SemanticRecordTable } from "./SemanticRecordTable";
import { WorkItemEditor } from "./WorkItemEditor";
import { DocumentBody } from "./DocumentBody";
import { DocumentEditor } from "./DocumentEditor";
import { WorkItemRelationships, WorkItemStatus } from "./WorkItemRelationships";
import { canEditDocument } from "../../../domain/widgets/documentEditing";
import { callMcpTool } from "../../../utils/mcp/mcpAppBridge";
import { bindRecordIdentifiers, readRecordPath } from "../../../domain/widgets/workItemEditing";
import CheckIcon from "../../../assets/icons/CheckIcon";
import ListIcon from "../../../assets/icons/ListIcon";
import UserIcon from "../../../assets/icons/UserIcon";
import LeftArrowIcon from "../../../assets/icons/LeftArrow";
import { FileArchiveIcon, ExternalLinkIcon, PencilIcon, TableIcon } from "../../../assets/icons/WorkspaceIcons";
import { FlagIcon, CalendarIcon, ClockIcon, TagIcon, IdCardIcon, CircleIcon } from "../../../assets/icons/WidgetIcons";
import { canCallMcpTools, openExternalUrl } from "../../../utils/mcp/mcpAppBridge";
import { extractSemanticRecords, projectSemanticRecord, readOperationReceipt, readToolOperationReceipt, type RecordKind, type OperationReceipt } from "../../../domain/widgets/recordSemantics";
import { getEditableWorkItemFields } from "../../../domain/widgets/workItemEditing";
import styles from "../../../styles/semanticRecords.module.css";

const dateLabel = (value: string | null) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric", ...(/^\d{4}-\d{2}-\d{2}$/.test(value) && { timeZone: "UTC" }) })
    : value;
};

export function SemanticRecordsLayout({ records, fields, kind, receipt, data, onBack, onRecordUpdated, onOpenDocument, ...layoutProps }: SemanticRecordsProps) {
  const [documentSelection, setDocumentSelection] = useState<{ source: unknown; record: unknown; fromTable: boolean } | null>(null);
  const [documentLoading, setDocumentLoading] = useState(false);
  const [documentError, setDocumentError] = useState("");
  const loadVersion = useRef(0);
  const latestRecords = useRef(records);
  latestRecords.current = records;
  useEffect(() => () => { loadVersion.current++; }, []);
  const [editing, setEditing] = useState<{ key: string; record: unknown } | null>(null);
  const [documentTableView, setDocumentTableView] = useState(false);
  // A retained document preference must not switch a work-item result to a table.
  const showingTable = kind === "document" && documentTableView;
  const openButton = useRef<HTMLElement | null>(null);
  const [editorBusy, setEditorBusy] = useState(false);
  const [notice, setNotice] = useState<{ key: string; message: string; confirmed: boolean } | null>(null);
  const id = useId();
  const entries = useMemo(() => records.flatMap((record, sourceIndex) => {
    const item = projectSemanticRecord(record, fields, kind);
    return item ? [{ item, record, sourceIndex }] : [];
  }), [records, fields, kind]);
  const items = entries.map((entry) => entry.item);
  const activeDocumentSelection = documentSelection && entries.some((entry) => entry.record === documentSelection.source) ? documentSelection : null;
  const currentEditing = editing && (entries.some((entry) => entry.record === editing.record) || activeDocumentSelection?.record === editing.record) ? editing : null;
  const operation = receipt || readOperationReceipt(data);
  const action = operation.action === "create" ? "created" : operation.action === "update" ? "updated" : "deleted";
  const outcomeTitle = operation.outcome === "confirmed" && operation.action
    ? `${kind === "document" ? "Document" : "Work item"} ${action}`
    : operation.outcome === "pending" ? "Request pending"
    : operation.outcome === "failed" ? "Request not completed"
    : null;
  const openRecord = async (index: number) => {
    if (kind !== "document" || index < 0 || index >= entries.length) return;
    if (onOpenDocument) { onOpenDocument(entries[index].record); return; }
    openButton.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const entry = entries[index];
    const version = ++loadVersion.current;
    setDocumentSelection({ source: entry.record, record: entry.record, fromTable: showingTable });
    setDocumentTableView(false); setDocumentError("");
    const detail = layoutProps.actions?.find((action) => action.enabled !== false && action.tool && /^(view|view_details|detail|read|get_item)$/i.test(action.id));
    if (!detail || !canCallMcpTools()) return;
    const contract = layoutProps.actions?.find((action) => action.documentEdit?.refresh?.tool === detail.tool)?.documentEdit;
    const args = detail.itemIdentifiers ? bindRecordIdentifiers(entry.record, detail.itemIdentifiers, fields) : contract?.refresh ? bindRecordIdentifiers(entry.record, contract.refresh.identifiers, fields) : null;
    const identifier = readRecordPath(entry.record, "id", fields) ?? readRecordPath(entry.record, "_id", fields);
    if (!args && (detail.itemIdentifiers || contract?.refresh)) return;
    if (!args && typeof identifier !== "string" && typeof identifier !== "number") return;
    setDocumentLoading(true);
    try {
      const result = await callMcpTool(detail.tool, { ...contract?.refresh?.arguments, ...(args || { id: identifier }) });
      if (version !== loadVersion.current || latestRecords.current !== records) return;
      if (readToolOperationReceipt(result).outcome === "failed") throw new Error("The document detail tool could not load this record.");
      const raw = result && typeof result === "object" ? result as Record<string, any> : {};
      const data = raw.structuredContent?.data ?? raw.data;
      const returned = extractSemanticRecords(data).find((record) => String(readRecordPath(record, "id", fields) ?? readRecordPath(record, "_id", fields)) === String(identifier));
      if (returned) setDocumentSelection((selection) => selection && selection.source === entry.record ? { ...selection, record: returned } : selection);
    } catch { if (version === loadVersion.current) setDocumentError("The latest content could not be loaded. Showing the returned document."); }
    finally { if (version === loadVersion.current) setDocumentLoading(false); }
  };
  const Icon = kind === "document" ? FileArchiveIcon : ListIcon;
  const tableAvailable = kind === "document" && ((layoutProps.actions?.length || 0) > 0 || items.length > 1 || Boolean(layoutProps.pagination?.totalPages));

  const visibleEntries = kind === "document" && activeDocumentSelection ? entries.filter((entry) => entry.record === activeDocumentSelection.source).map((entry) => ({ ...entry, record: activeDocumentSelection.record, item: projectSemanticRecord(activeDocumentSelection.record, fields, "document") || entry.item })) : entries;
  const documentBack = kind === "document" && activeDocumentSelection ? () => { loadVersion.current++; setDocumentLoading(false); setDocumentError(""); setDocumentTableView(activeDocumentSelection.fromTable); setDocumentSelection(null); setEditing(null); window.requestAnimationFrame(() => openButton.current?.focus()); } : onBack;

  return <section className={styles.workspace} aria-label={kind === "document" ? "Documents" : "Work items"}>
    {documentBack && <div className={styles.toolbar}><button type="button" disabled={Boolean(currentEditing && editorBusy)} onClick={documentBack}><LeftArrowIcon size={15} />{kind === "document" ? "Back to documents" : "Back to records"}</button></div>}
    {documentLoading && <p className={styles.note} role="status">Loading document…</p>}
    {documentError && <p className={styles.note} role="status">{documentError}</p>}
    {outcomeTitle && <div className={styles.receipt} data-outcome={operation.outcome} role="status">
      {operation.outcome === "confirmed" ? <CheckIcon size={18} /> : <Icon size={18} />}
      <div><h2>{outcomeTitle}</h2><p>{operation.message || (operation.outcome === "confirmed" ? "Confirmed by the tool response." : operation.outcome === "pending" ? "The tool accepted this request; completion is not confirmed." : "The tool reported an unsuccessful operation.")}</p></div>
    </div>}
    {showingTable ? <SemanticRecordTable items={items} onOpen={(index) => void openRecord(index)} editable={layoutProps.actions?.some((action) => Boolean(action.documentEdit))} /> : !items.length ? <p className={styles.empty}>No {kind === "document" ? "document" : "work-item"} details were returned.</p> : <div className={styles.list}>
      {visibleEntries.map(({ item, record, sourceIndex }) => {
        const key = `${item.identifier || "record"}:${sourceIndex}`;
        const isOpen = items.length === 1 || (kind === "document" && Boolean(activeDocumentSelection));
        const editAction = canCallMcpTools() ? layoutProps.actions?.find((action) => kind === "document" ? canEditDocument(record, action, layoutProps.audience, fields) : getEditableWorkItemFields(record, action, layoutProps.audience, fields).length > 0) : undefined;
        const metadata = [
          { label: "Priority", value: item.priority, Icon: FlagIcon },
          { label: "Assignee", value: item.owner || (item.ownerRecorded ? "Unassigned" : null), Icon: UserIcon },
          ...(kind === "work-item" ? [{ label: "Due date", value: dateLabel(item.due), Icon: CalendarIcon }] : []),
          { label: kind === "work-item" ? "Reporter" : "Author", value: item.author, Icon: IdCardIcon },
          { label: "Type", value: item.category, Icon },
          ...(kind === "document" ? [{ label: "Due", value: dateLabel(item.due), Icon: CalendarIcon }] : []),
        ].filter((entry) => entry.value !== null);
        const dates = [{ label: "Created", value: dateLabel(item.created) }, { label: "Updated", value: dateLabel(item.updated) }].filter((entry) => entry.value !== null);
        return <article className={kind === "work-item" ? `${styles.record} ${styles.ticketRecord}` : styles.record} data-detail={kind === "work-item" && isOpen ? true : undefined} key={key}>
          <div className={styles.recordHeader}>
            <div className={styles.titleGroup}>
              {item.identifier && <span className={styles.identifier}>{item.identifier}</span>}
              {visibleEntries.length === 1 && isOpen ? <h1>{item.title}</h1> : kind === "document" ? <h2><button type="button" className={styles.expand} aria-expanded={isOpen} aria-controls={`semantic-body-${id}-${sourceIndex}`} onClick={() => void openRecord(entries.findIndex((entry) => entry.sourceIndex === sourceIndex))}>{item.title}</button></h2> : <h2>{item.title}</h2>}
            </div>
            <div className={styles.recordControls}>
              {item.status && (kind === "work-item" ? <WorkItemStatus status={item.status} /> : <span className={styles.badge}><CircleIcon size={9} />{item.status}</span>)}
              {editAction && <button className={styles.editButton} type="button" aria-label={`Edit ${item.identifier || item.title}`} aria-expanded={editing?.key === key && editing.record === record} aria-controls={`semantic-editor-${id}-${sourceIndex}`} disabled={currentEditing !== null && (currentEditing.key !== key || editorBusy)} onClick={() => { setEditorBusy(false); setEditing({ key, record }); }}><PencilIcon size={15} />Edit</button>}
            </div>
          </div>
          {metadata.length > 0 && <dl className={styles.metadata}>{metadata.map(({ label, value, Icon }) => <div key={label}><dt><Icon size={14} />{label}</dt><dd>{value}</dd></div>)}</dl>}
          {item.labelsRecorded && <div className={styles.labelRow}><span className={styles.metaLabel}><TagIcon size={14} />Labels</span>{item.labels.length > 0 ? <ul className={styles.tags} aria-label="Labels">{item.labels.map((label, labelIndex) => <li key={`${label}:${labelIndex}`}>{label}</li>)}</ul> : <span className={styles.noLabels}>No labels</span>}</div>}
          {kind === "work-item" && <WorkItemRelationships record={record} fields={fields} identifier={item.identifier} open={isOpen} />}
          {kind === "document" && <div id={`semantic-body-${id}-${sourceIndex}`} hidden={!isOpen} className={styles.body}>
            <h3>Content</h3><DocumentBody record={record} fields={fields} baseUrl={item.url || undefined} />
            {operation.outcome === "unknown" && <p className={styles.note}>This document was returned by the tool. Its creation or update is not confirmed by this result.</p>}
          </div>}
          {dates.length > 0 || item.url ? <footer className={styles.recordFooter}>
            {dates.length > 0 && <dl className={styles.dates}>{dates.map(({ label, value }) => <div key={label}><dt><ClockIcon size={12} />{label}</dt><dd>{value}</dd></div>)}</dl>}
            {item.url && <a className={styles.source} href={item.url} target="_blank" rel="noopener noreferrer" onClick={(event) => { event.preventDefault(); openExternalUrl(item.url!); }}>Open {kind === "document" ? "document" : "work item"}<ExternalLinkIcon size={14} /></a>}
          </footer> : null}
          {notice?.key === key && <p className={styles.savedNotice} data-confirmed={notice.confirmed} role="status">{notice.confirmed && <CheckIcon size={15} />}{notice.message}</p>}
          {editing?.key === key && editing.record === record && editAction && <div id={`semantic-editor-${id}-${sourceIndex}`}>{kind === "document" ? <DocumentEditor record={record} fields={fields} action={editAction} baseUrl={item.url || undefined} onCancel={() => { setEditing(null); setEditorBusy(false); }} onBusyChange={setEditorBusy} onSaved={(returned, message) => { const source = documentSelection?.source || record; onRecordUpdated?.(source, returned); if (documentSelection) setDocumentSelection({ source: returned, record: returned, fromTable: documentSelection.fromTable }); setEditing(null); setEditorBusy(false); setNotice({ key, message, confirmed: true }); }} /> : <WorkItemEditor key={`${key}:${editAction.tool}`} record={record} fields={fields} action={editAction} recordLabel={item.identifier || item.title} onCancel={() => { setEditing(null); setEditorBusy(false); }} onBusyChange={setEditorBusy} onSaved={(returned, message, confirmed) => { onRecordUpdated?.(record, returned); setEditing(null); setEditorBusy(false); setNotice({ key, message, confirmed }); }} />}</div>}
        </article>;
      })}
    </div>}
    {tableAvailable && <div className={styles.viewControls}><button className={styles.viewButton} type="button" disabled={Boolean(currentEditing && editorBusy)} onClick={() => { setEditing(null); setEditorBusy(false); setDocumentSelection(null); setDocumentTableView((value) => !value); }} aria-pressed={showingTable}><TableIcon size={16} />{showingTable ? "Record view" : "Table view"}</button></div>}
  </section>;
}
