import { useId, useState } from "react";
import { BracesIcon as Braces, Plus, TableIcon as Table2, TrashIcon as Trash2 } from "../../../assets/icons";
import { displayFieldValue, parseApiFields, type ApiFieldRow } from "../../../utils/mcp/apiFieldRows";
import type { ApiFieldsEditorProps } from "../../../interfaces/common/apiEditor.interface";
import ui from "../../../styles/workspace.module.css";
import styles from "../../../styles/apiFieldsEditor.module.css";

export function ApiFieldsEditor({ label, rows, onChange, dynamic = true, onPendingChange, bodyMode, onBodyModeChange }: ApiFieldsEditorProps) {
  const id = useId();
  const [raw, setRaw] = useState<string | null>(null);
  const [error, setError] = useState("");
  const multipart = bodyMode === "multipart";
  const update = (index: number, changes: Partial<ApiFieldRow>) => onChange(rows.map((row, i) => i === index ? { ...row, ...changes } : row));
  const changePartType = (index: number, file: boolean) => {
    onChange(rows.map((row, i) => {
      if (i !== index) return row;
      if (file) return { key: row.key, type: "file", isDynamic: true, required: true };
      return { key: row.key, type: "string", value: "", isDynamic: true };
    }));
  };
  const changeMode = (mode: "json" | "multipart") => {
    setError("");
    if (mode === "json" && rows.some((row) => row.type === "file")) {
      setError("Remove the File rows or change them to Text before switching to Raw (JSON).");
      return;
    }
    onBodyModeChange?.(mode);
  };
  const apply = () => {
    try {
      const next = parseApiFields(raw || "[]", dynamic);
      if (next.some((row) => typeof row.type === "string" && row.type.trim().toLowerCase() === "file")) {
        throw new Error("File fields can only be added in a Form data body.");
      }
      onChange(next); setRaw(null); onPendingChange?.(false); setError("");
    }
    catch (err) { setError(err instanceof Error ? err.message : "Invalid JSON."); }
  };
  return <section className={styles.editor} aria-labelledby={`${id}-label`}>
    <div className={styles.toolbar}>
      <h3 id={`${id}-label`}>{label}</h3>
      <div className={styles.toolbarActions}>
        {onBodyModeChange && <label className={styles.mode}><span>Body format</span><select className={ui.select} value={bodyMode || "json"} disabled={raw !== null} onChange={(event) => changeMode(event.target.value === "multipart" ? "multipart" : "json")}><option value="json">Raw (JSON)</option><option value="multipart">Form data</option></select></label>}
        {!multipart && <button type="button" className={ui.button} onClick={() => { if (raw !== null) apply(); else { setRaw(JSON.stringify(rows, null, 2)); onPendingChange?.(true); } }}>{raw !== null ? <Table2 size={13} /> : <Braces size={13} />}{raw !== null ? "Apply JSON" : "Edit JSON"}</button>}
      </div>
    </div>
    {multipart && <p className={ui.help}>Use Text for ordinary form fields. Files are selected when running a tool and aren’t saved with the API.</p>}
    {!multipart && raw !== null ? <label className={ui.field}><span className={ui.visuallyHidden}>{label} JSON</span><textarea className={`${ui.textarea} ${ui.mono}`} rows={7} value={raw} onChange={(event) => setRaw(event.target.value)} /><span className={ui.help}>Apply JSON before saving the API. Use field rows to preserve dynamic and static settings. Inline editing can use inputName, recordPath, options and inputSchema from the API's actual request contract.</span></label> : <>
      {rows.length > 0 && !multipart && <div className={styles.columnLabels} aria-hidden="true"><span>Key</span><span>Value / example</span><span>{dynamic ? "Input" : "Header"}</span><span /></div>}
      <div className={styles.rows}>{rows.map((row, index) => {
        const file = multipart && row.type === "file";
        return <div key={index} className={`${styles.row} ${multipart ? styles.partRow : ""}`}>
          <input className={ui.input} aria-label={`${label} key ${index + 1}`} placeholder="Key" value={row.key} onChange={(event) => update(index, { key: event.target.value })} />
          {multipart && <select className={ui.select} aria-label={`${label} part type ${index + 1}`} value={file ? "file" : "text"} onChange={(event) => changePartType(index, event.target.value === "file")}><option value="text">Text</option><option value="file">File</option></select>}
          {file ? <span className={styles.static}>Selected when running</span> : <input className={ui.input} aria-label={`${label} value ${index + 1}`} placeholder={row.value === undefined ? "Configured value retained" : "Value"} value={displayFieldValue(row.value)} onChange={(event) => update(index, { value: event.target.value })} />}
          {file ? <label className={styles.required}><input type="checkbox" aria-label={`${label} file ${index + 1} required`} checked={row.required !== false} onChange={(event) => update(index, { required: event.target.checked })} />Required</label> : dynamic ? <select className={ui.select} aria-label={`${label} source ${index + 1}`} value={row.isDynamic === false ? "static" : "dynamic"} onChange={(event) => update(index, { isDynamic: event.target.value === "dynamic" })}><option value="dynamic">Dynamic</option><option value="static">Static</option></select> : <span className={styles.static}>Static</span>}
          <button className={ui.iconButton} type="button" aria-label={`Remove ${label.toLowerCase()} field ${index + 1}`} onClick={() => { onChange(rows.filter((_, i) => i !== index)); setError(""); }}><Trash2 size={14} /></button>
          {file && <label className={styles.fileLimit}><span>Max file size (MB)</span><input type="number" className={ui.input} aria-label={`${label} file ${index + 1} maximum size in MB`} min="0.000001" max="10" step="any" value={typeof row.maxFileBytes === "number" ? row.maxFileBytes / 1_000_000 : ""} placeholder="5" onChange={(event) => update(index, { maxFileBytes: event.target.value ? Math.round(Number(event.target.value) * 1_000_000) : undefined })} /></label>}
        </div>;
      })}</div>
      <button type="button" className={ui.button} onClick={() => onChange([...rows, { key: "", value: "", isDynamic: dynamic, ...(multipart ? { type: "string" } : {}) }])}><Plus size={14} />Add field</button>
      {!rows.length && <p className={ui.help}>No {label.toLowerCase()} configured.</p>}
    </>}
    {error && <p role="alert" className={ui.error}>{error}</p>}
  </section>;
}
