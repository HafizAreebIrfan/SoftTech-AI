import { useEffect, useId, useRef, useState } from "react";
import type { DocumentEditorProps } from "../../../interfaces/mcp/documentWidget.interface";
import { readToolOperationReceipt } from "../../../domain/widgets/recordSemantics";
import { buildDocumentUpdate, canEditDocument, findReturnedDocument, readDocumentEditBody, sameDocumentVersion } from "../../../domain/widgets/documentEditing";
import { bindRecordIdentifiers } from "../../../domain/widgets/workItemEditing";
import { DOCUMENT_MAX_LENGTH, equivalentDocumentHtml, isSimpleDocumentHtml, sanitizeDocumentHtml } from "../../../domain/widgets/documentContent";
import { documentSourceIsSafe } from "../../../domain/widgets/documentSourceSafety";
import { callMcpTool } from "../../../utils/mcp/mcpAppBridge";
import { SaveIcon, PencilIcon, TableIcon } from "../../../assets/icons/WorkspaceIcons";
import ListIcon from "../../../assets/icons/ListIcon";
import SpinnerIcon from "../../../assets/icons/SpinnerIcon";
import styles from "../../../styles/document.module.css";

export function DocumentEditor({ record, fields, action, baseUrl, onCancel, onSaved, onBusyChange }: DocumentEditorProps) {
  const contract = action.documentEdit!;
  const raw = readDocumentEditBody(record, contract, fields) || "";
  const initialHtml = contract.body.format === "html" ? sanitizeDocumentHtml(raw, baseUrl) : raw;
  const editor = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(raw);
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState("");
  const [confirmation, setConfirmation] = useState(false);
  const mounted = useRef(true);
  const sent = useRef(false);
  const saving = useRef(false);
  const submitted = useRef("");
  const id = useId();
  const rich = contract.body.format === "html" && isSimpleDocumentHtml(raw);

  useEffect(() => {
    mounted.current = true;
    if (editor.current) { editor.current.innerHTML = initialHtml; editor.current.focus(); }
    if (!rich) document.getElementById(id)?.focus();
    return () => { mounted.current = false; };
  }, []);

  const runCommand = (command: string, value?: string) => {
    if (!editor.current || busy || attempted) return;
    if (typeof document.execCommand !== "function") { setError("This host cannot apply formatting commands. You can still edit the existing content."); return; }
    const selection = window.getSelection();
    if (!selection?.anchorNode || !editor.current.contains(selection.anchorNode)) return;
    editor.current.focus();
    document.execCommand(command, false, value);
    setChanged(editor.current.innerHTML !== initialHtml);
  };
  const html = () => rich ? sanitizeDocumentHtml(editor.current?.innerHTML || "", baseUrl) : text;
  const setLoading = (value: boolean) => { setBusy(value); onBusyChange(value); };

  const readLatest = async (): Promise<unknown | null> => {
    const refresh = contract.refresh;
    const args = refresh && bindRecordIdentifiers(record, refresh.identifiers, fields);
    if (!refresh || !args) return null;
    const result = await callMcpTool(refresh.tool, { ...refresh.arguments, ...args });
    return findReturnedDocument(result, record, contract, fields);
  };
  const matches = (current: unknown, expected: string) => {
    const returned = readDocumentEditBody(current, contract, fields);
    if (returned === null) return false;
    return contract.body.format === "html" ? equivalentDocumentHtml(returned, expected, baseUrl) : returned === expected;
  };
  const verify = async () => {
    if (busy) return;
    setLoading(true);
    try {
      const latest = await readLatest();
      if (!mounted.current) return;
      if (latest && matches(latest, submitted.current)) onSaved(latest, "Document changes verified by the latest record.");
      else setOutcome("The latest document does not yet match the request. No update was sent again.");
    } catch { if (mounted.current) setOutcome("The document could not be checked. No update was sent again."); }
    finally { if (mounted.current) setLoading(false); }
  };
  const save = async () => {
    if (busy || saving.current || sent.current || !canEditDocument(record, action, "admin", fields)) return;
    if ((rich ? editor.current?.innerHTML.length || 0 : text.length) > DOCUMENT_MAX_LENGTH) { setError("Document content is too large to edit in this widget. No truncated update was sent."); return; }
    const content = html();
    if (!content.trim()) { setError("Enter document content before saving."); return; }
    if (!rich && contract.body.format === "html" && !documentSourceIsSafe(content, baseUrl)) { setError("Remove active scripts, embedded controls, and unsafe links before saving."); return; }
    saving.current = true;
    setLoading(true); setError("");
    let sentRequest = false;
    try {
      let source = record;
      if (contract.refresh) {
        const latest = await readLatest();
        if (!mounted.current) return;
        if (!latest || !sameDocumentVersion(record, latest, contract, fields) || !matches(latest, raw)) {
          setError("This document changed or could not be verified. Close the editor and reopen the latest record before saving.");
          return;
        }
        source = latest;
      }
      const args = buildDocumentUpdate(source, contract, content, fields);
      sent.current = true; sentRequest = true; submitted.current = content; setAttempted(true); setConfirmation(false);
      const result = await callMcpTool(action.tool, args);
      if (!mounted.current) return;
      const receipt = readToolOperationReceipt(result);
      const returned = findReturnedDocument(result, record, contract, fields);
      if (receipt.outcome !== "pending" && receipt.outcome !== "failed" && returned && matches(returned, content)) { onSaved(returned, "Document changes confirmed by the returned record."); return; }
      if (receipt.outcome !== "pending" && receipt.outcome !== "failed" && contract.refresh) {
        const latest = await readLatest();
        if (!mounted.current) return;
        if (latest && matches(latest, content)) { onSaved(latest, "Document changes verified by the latest record."); return; }
      }
      setOutcome(receipt.outcome === "pending" ? "Document update pending. Completion is not confirmed." : receipt.outcome === "failed" ? "The tool did not confirm the document update. The original content remains visible." : "The document update was sent, but the saved content is not confirmed.");
    } catch (error) {
      if (mounted.current) {
        if (sentRequest) setOutcome("The update may have reached the server, but could not be confirmed. Check the latest document before sending another update.");
        else setError(error instanceof Error ? error.message : "The current document could not be verified.");
      }
    } finally { saving.current = false; if (mounted.current) setLoading(false); }
  };

  return <form className={styles.editor} aria-label="Edit document content" aria-busy={busy} onSubmit={(event) => { event.preventDefault(); if (action.requiresConfirmation && !confirmation) setConfirmation(true); else void save(); }}>
    <header className={styles.editorHeader}><PencilIcon size={17} /><h2>Edit document</h2></header>
    <p className={styles.help}>Save uses the registered update tool and the latest returned version. Unrelated title and status values are preserved.</p>
    {rich && <div className={styles.formatToolbar} aria-label="Document formatting">
      <button type="button" disabled={busy || attempted} aria-label="Bold" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("bold")}><strong>B</strong></button>
      <button type="button" disabled={busy || attempted} aria-label="Italic" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("italic")}><em>I</em></button>
      <button type="button" disabled={busy || attempted} onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("formatBlock", "h2")}>Heading</button>
      <button type="button" disabled={busy || attempted} onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("formatBlock", "p")}>Paragraph</button>
      <button type="button" disabled={busy || attempted} aria-label="Bullet list" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("insertUnorderedList")}><ListIcon size={16} />Bullets</button>
      <button type="button" disabled={busy || attempted} aria-label="Numbered list" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("insertOrderedList")}>Numbered list</button>
      <button type="button" disabled={busy || attempted} aria-label="Insert table" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("insertHTML", "<table><tbody><tr><th>Heading</th><th>Heading</th></tr><tr><td>Value</td><td>Value</td></tr></tbody></table><p><br></p>")}><TableIcon size={16} />Table</button>
    </div>}
    {rich ? <div ref={editor} className={`${styles.document} ${styles.editable}`} contentEditable={!busy && !attempted} suppressContentEditableWarning role="textbox" aria-label="Document content" aria-multiline="true" tabIndex={0} onClick={(event) => { if (event.target instanceof Element && event.target.closest("a")) event.preventDefault(); }} onDrop={(event) => event.preventDefault()} onInput={() => setChanged(editor.current?.innerHTML !== initialHtml)} onPaste={(event) => { event.preventDefault(); const clipboard = event.clipboardData.getData("text/html") || event.clipboardData.getData("text/plain").replace(/[&<>]/g, (value) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[value]!).replace(/\n/g, "<br>"); runCommand("insertHTML", sanitizeDocumentHtml(clipboard, baseUrl)); }} /> : <label className={styles.sourceField} htmlFor={id}>{contract.body.format === "html" ? "Document storage markup" : "Document content"}<textarea id={id} value={text} disabled={busy || attempted} rows={12} onChange={(event) => { setText(event.target.value); setChanged(event.target.value !== raw); }} /><span className={styles.help}>Advanced markup is preserved in source mode instead of stripping unsupported document features.</span></label>}
    {error && <p className={styles.error} role="alert">{error}</p>}
    {confirmation && <p className={styles.notice}>{action.confirmationMessage || "Save this document update?"}</p>}
    {outcome && <p className={styles.notice} role="status">{outcome}</p>}
    <footer className={styles.actions}>{attempted && contract.refresh && <button type="button" disabled={busy} onClick={() => void verify()}>Check latest document</button>}<button type="button" disabled={busy} onClick={onCancel}>{attempted ? "Close editor" : "Cancel"}</button>{!attempted && <button className={styles.primary} type="submit" disabled={!changed || busy}><SaveIcon size={16} />{confirmation ? "Confirm save" : "Save document"}</button>}{busy && <span role="status"><SpinnerIcon size={16} />Checking document…</span>}</footer>
  </form>;
}
