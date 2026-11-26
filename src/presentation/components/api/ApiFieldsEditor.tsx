import { useId, useState } from "react";
import { BracesIcon as Braces, Plus, TableIcon as Table2, TrashIcon as Trash2 } from "../../../assets/icons";
import { displayFieldValue, parseApiFields } from "../../../utils/mcp/apiFieldRows";
import type { ApiFieldsEditorProps } from "../../../interfaces/common/apiEditor.interface";
import ui from "../../../styles/workspace.module.css";
import styles from "../../../styles/apiFieldsEditor.module.css";

export function ApiFieldsEditor({ label, rows, onChange, dynamic = true, onPendingChange }: ApiFieldsEditorProps) {
  const id = useId();
  const [raw, setRaw] = useState<string | null>(null);
  const [error, setError] = useState("");
  const update = (index: number, field: string, value: unknown) => onChange(rows.map((row, i) => i === index ? { ...row, [field]: value } : row));
  const apply = () => {
    try { const next = parseApiFields(raw || "[]", dynamic); onChange(next); setRaw(null); onPendingChange?.(false); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Invalid JSON."); }
  };
  return <section className={styles.editor} aria-labelledby={`${id}-label`}>
    <div className={styles.toolbar}><h3 id={`${id}-label`}>{label}</h3><button type="button" className={ui.button} onClick={() => { if (raw !== null) apply(); else { setRaw(JSON.stringify(rows, null, 2)); onPendingChange?.(true); } }}>{raw !== null ? <Table2 size={13} /> : <Braces size={13} />}{raw !== null ? "Apply JSON" : "Edit JSON"}</button></div>
    {raw !== null ? <label className={ui.field}><span className={ui.visuallyHidden}>{label} JSON</span><textarea className={`${ui.textarea} ${ui.mono}`} rows={7} value={raw} onChange={(event) => setRaw(event.target.value)} /><span className={ui.help}>Apply JSON before saving the API. Use field rows to preserve dynamic and static settings. Inline editing can use inputName, recordPath, options and inputSchema from the API's actual request contract.</span></label> : <>
      {rows.length > 0 && <div className={styles.columnLabels} aria-hidden="true"><span>Key</span><span>Value / example</span><span>{dynamic ? "Input" : "Header"}</span><span /></div>}
      <div className={styles.rows}>{rows.map((row, index) => <div key={index} className={styles.row}>
        <input className={ui.input} aria-label={`${label} key ${index + 1}`} placeholder="Key" value={row.key} onChange={(event) => update(index, "key", event.target.value)} />
        <input className={ui.input} aria-label={`${label} value ${index + 1}`} placeholder={row.value === undefined ? "Configured value retained" : "Value"} value={displayFieldValue(row.value)} onChange={(event) => update(index, "value", event.target.value)} />
        {dynamic ? <select className={ui.select} aria-label={`${label} source ${index + 1}`} value={row.isDynamic === false ? "static" : "dynamic"} onChange={(event) => update(index, "isDynamic", event.target.value === "dynamic")}><option value="dynamic">Dynamic</option><option value="static">Static</option></select> : <span className={styles.static}>Static</span>}
        <button className={ui.iconButton} type="button" aria-label={`Remove ${label.toLowerCase()} field ${index + 1}`} onClick={() => onChange(rows.filter((_, i) => i !== index))}><Trash2 size={14} /></button>
      </div>)}</div>
      <button type="button" className={ui.button} onClick={() => onChange([...rows, { key: "", value: "", isDynamic: dynamic }])}><Plus size={14} />Add field</button>
      {!rows.length && <p className={ui.help}>No {label.toLowerCase()} configured.</p>}
    </>}
    {error && <p role="alert" className={ui.error}>{error}</p>}
  </section>;
}
