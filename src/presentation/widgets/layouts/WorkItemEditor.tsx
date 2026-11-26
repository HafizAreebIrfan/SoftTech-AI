import { useEffect, useId, useRef, useState } from "react";
import type { WidgetAction } from "../../../domain/entities/GenericWidget";
import type { WorkItemEditorProps } from "../../../interfaces/mcp/workItemEditor.interface";
import { readToolOperationReceipt } from "../../../domain/widgets/recordSemantics";
import { bindRecordIdentifiers, buildWorkItemUpdate, findUpdatedWorkItem, getEditableWorkItemFields, mergeReturnedRecord, workItemChangesMatch } from "../../../domain/widgets/workItemEditing";
import { callMcpTool } from "../../../utils/mcp/mcpAppBridge";
import { SaveIcon, PencilIcon } from "../../../assets/icons/WorkspaceIcons";
import SpinnerIcon from "../../../assets/icons/SpinnerIcon";
import { FileTextIcon, CircleIcon } from "../../../assets/icons/WidgetIcons";
import UserIcon from "../../../assets/icons/UserIcon";
import styles from "../../../styles/semanticRecords.module.css";

const icons = { status: CircleIcon, assignee: UserIcon, description: FileTextIcon };

export function WorkItemEditor({ record, fields, action, recordLabel, onCancel, onSaved, onBusyChange }: WorkItemEditorProps) {
  const editable = getEditableWorkItemFields(record, action, "admin", fields);
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(editable.map((field) => [field.contract.role, field.initialValue])));
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);
  const [verification, setVerification] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const active = useRef(true);
  const requestStarted = useRef(false);
  const submitted = useRef<{ draft: Record<string, string>; changed: NonNullable<WidgetAction["edit"]>["fields"] } | null>(null);
  const id = useId();
  const changed = editable.some((field) => draft[field.contract.role] !== field.initialValue);

  useEffect(() => {
    active.current = true;
    formRef.current?.querySelector<HTMLElement>("select, input, textarea")?.focus();
    return () => { active.current = false; };
  }, []);

  const fieldError = (field: typeof editable[number]) => {
    const value = draft[field.contract.role];
    if (value !== field.initialValue && !value?.trim()) return `${field.contract.label} cannot be cleared by this tool.`;
    return null;
  };

  const verify = async (saveDraft: Record<string, string>, changedFields: NonNullable<WidgetAction["edit"]>["fields"], afterSave = false): Promise<boolean> => {
    const refresh = action.edit?.refresh;
    const identifiers = refresh && bindRecordIdentifiers(record, refresh.identifiers, fields);
    if (!refresh || !identifiers || !action.edit) return false;
    setChecking(true);
    try {
      const result = await callMcpTool(refresh.tool, identifiers);
      if (!active.current) return true;
      const updated = readToolOperationReceipt(result).outcome !== "failed" ? findUpdatedWorkItem(result, record, action.edit, fields) : null;
      if (updated && workItemChangesMatch(updated, changedFields, saveDraft, fields)) {
        onSaved(mergeReturnedRecord(record, updated), "Changes verified by the latest record.", true);
        return true;
      }
      if (!afterSave) setOutcome("The latest record does not yet match this request. No update was sent again.");
    } catch {
      if (active.current && !afterSave) setOutcome("The latest record could not be checked. No update was sent again.");
    } finally {
      if (active.current) setChecking(false);
    }
    return false;
  };

  const save = async () => {
    if (busy || attempted || requestStarted.current || !action.edit) return;
    let update: ReturnType<typeof buildWorkItemUpdate>;
    try {
      update = buildWorkItemUpdate(record, action.edit, editable, draft, fields);
      if (!update.changed.length) return;
    } catch (error) {
      setError(error instanceof Error ? error.message : "Check the edited fields.");
      return;
    }
    requestStarted.current = true;
    setConfirmation(false);
    setError(null);
    setBusy(true);
    onBusyChange?.(true);
    setAttempted(true);
    const saveDraft = { ...draft };
    submitted.current = { draft: saveDraft, changed: update.changed };
    try {
      const result = await callMcpTool(action.tool, update.args);
      if (!active.current) return;
      const receipt = readToolOperationReceipt(result);
      if (receipt.outcome === "failed") {
        setOutcome("The tool did not confirm this update. Check the latest record before making another request.");
        setVerification(Boolean(action.edit.refresh));
        return;
      }
      const updated = findUpdatedWorkItem(result, record, action.edit, fields);
      if (receipt.outcome !== "pending" && updated && workItemChangesMatch(updated, update.changed, saveDraft, fields)) {
        onSaved(mergeReturnedRecord(record, updated), "Changes confirmed by the returned record.", true);
        return;
      }
      if (receipt.outcome !== "pending" && await verify(saveDraft, update.changed, true)) return;
      if (!active.current) return;
      setOutcome(receipt.outcome === "pending" ? "Request pending. The tool accepted this update; completion is not confirmed." : receipt.outcome === "confirmed" && receipt.action === "update" ? "The update was confirmed, but no refreshed record was returned. The summary still shows the previous values." : "The update was sent, but its saved state is not confirmed. The summary has not been changed.");
      setVerification(Boolean(action.edit.refresh));
    } catch {
      if (active.current) {
        setOutcome("The update could not be confirmed. It may have reached the server. Check the latest record before sending another update.");
        setVerification(Boolean(action.edit.refresh));
      }
    } finally {
      if (active.current) { setBusy(false); onBusyChange?.(false); }
    }
  };

  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  return <form ref={formRef} className={styles.editor} aria-label={`Edit ${recordLabel}`} aria-busy={busy} onSubmit={(event) => { event.preventDefault(); if (action.requiresConfirmation && !confirmation) setConfirmation(true); else void save(); }}>
    <header className={styles.editorHeader}><PencilIcon size={17} /><h3>Edit work item</h3></header>
    <p className={styles.editorHint}>Only supported fields are editable. Changes are sent when you save.</p>
    {error && <p ref={errorRef} tabIndex={-1} className={styles.formError} role="alert">{error}</p>}
    <div className={styles.editorGrid}>
      {editable.map((entry) => {
        const field = entry.contract;
        const Icon = icons[field.role];
        const message = fieldError(entry);
        const fieldId = `${id}-${field.role}`;
        const helpId = `${fieldId}-help`;
        return <div className={field.role === "description" ? styles.descriptionField : styles.editField} key={field.role}>
          <label htmlFor={fieldId}><Icon size={15} />{field.label}</label>
          {field.options ? <select id={fieldId} value={draft[field.role]} disabled={busy || attempted} aria-describedby={helpId} aria-invalid={Boolean(message)} onChange={(event) => { setDraft((draft) => ({ ...draft, [field.role]: event.target.value })); setError(null); }}>
            <option value="" disabled>Choose {field.label.toLowerCase()}</option>
            {field.options.map((option) => <option key={String(option.value)} value={String(option.value)}>{option.label}</option>)}
          </select> : field.role === "description" ? <textarea id={fieldId} rows={7} maxLength={16000} value={draft[field.role]} disabled={busy || attempted} aria-describedby={helpId} aria-invalid={Boolean(message)} onChange={(event) => { setDraft((draft) => ({ ...draft, [field.role]: event.target.value })); setError(null); }} /> : <input id={fieldId} type={field.format === "number" ? "number" : "text"} maxLength={500} value={draft[field.role]} disabled={busy || attempted} aria-describedby={helpId} aria-invalid={Boolean(message)} onChange={(event) => { setDraft((draft) => ({ ...draft, [field.role]: event.target.value })); setError(null); }} />}
          <p id={helpId} className={message ? styles.fieldError : styles.fieldHelp}>{message || (field.role === "description" ? "Description stays hidden in the summary." : field.sourceKey && field.sourceKey !== "name" && !field.options ? `Enter the ${field.sourceKey} accepted by this tool, not a display name.` : field.options ? "Choices use the values accepted by this tool." : "Use a value supported by the registered update tool.")}</p>
        </div>;
      })}
    </div>
    {confirmation && <div className={styles.confirmation} role="status"><p>{action.confirmationMessage || "Save these changes to this work item?"}</p></div>}
    {outcome && <p className={styles.editOutcome} role="status">{outcome}</p>}
    <footer className={styles.editorActions}>
      {verification && <button type="button" disabled={busy} onClick={async () => {
        if (!submitted.current) return;
        setBusy(true);
        onBusyChange?.(true);
        try { await verify(submitted.current.draft, submitted.current.changed); } finally { if (active.current) { setBusy(false); onBusyChange?.(false); } }
      }}>Check latest record</button>}
      <button type="button" disabled={busy} onClick={onCancel}>{attempted ? "Close editor" : "Cancel"}</button>
      {!attempted && <button className={styles.primaryButton} type="submit" disabled={!changed || busy}>{busy ? <SpinnerIcon size={16} /> : <SaveIcon size={16} />}{confirmation ? "Confirm save" : "Save changes"}</button>}
      {busy && <span className={styles.saving} role="status"><SpinnerIcon size={16} />{checking ? "Checking latest record…" : "Saving changes…"}</span>}
    </footer>
  </form>;
}
