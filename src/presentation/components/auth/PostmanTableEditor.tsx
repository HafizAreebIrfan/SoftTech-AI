import { useEffect, useRef, useState } from "react";
import type { PostmanTableEditorProps } from "../../../interfaces/auth/signup.interface";
import { parseJsonToRows, rowsToJsonStr } from "../../../infrastructure/store/signupStore";
import { ApiFieldsEditor } from "../api/ApiFieldsEditor";
import type { ApiFieldRow } from "../../../utils/mcp/apiFieldRows";
import { readMultipartRows } from "../../../utils/mcp/signupMultipartConfig";
import ui from "../../../styles/workspace.module.css";

function readRows(json: string, dynamic: boolean, multipart: boolean): ApiFieldRow[] {
  if (multipart) {
    try { return readMultipartRows(json, dynamic); }
    catch { return []; }
  }
  return parseJsonToRows(json, dynamic).filter((row) => row.key).map((row) => ({ ...row }));
}

export const PostmanTableEditor = ({ api, field, title, description, showDynamicToggle = true, updateApiField }: PostmanTableEditorProps) => {
  const json = api[field] || "";
  const isBody = field === "apiRequestBody";
  const multipart = isBody && api.bodyMode === "multipart";
  const preserveRows = api.bodyMode === "multipart";
  const emitted = useRef<string | null>(null);
  const [rows, setRows] = useState<ApiFieldRow[]>(() => readRows(json, showDynamicToggle, preserveRows));
  useEffect(() => {
    if (emitted.current === json) { emitted.current = null; return; }
    setRows(readRows(json, showDynamicToggle, preserveRows));
  }, [api.id, field, json, showDynamicToggle, preserveRows]);
  const change = (next: ApiFieldRow[]) => {
    setRows(next);
    const populated = next.filter((row) => row.key.trim());
    const value = preserveRows ? JSON.stringify(populated) : rowsToJsonStr(populated.map((row, index) => ({ id: `row-${index}`, key: row.key, value: typeof row.value === "string" ? row.value : row.value === undefined ? "" : JSON.stringify(row.value), isDynamic: row.isDynamic !== false })), showDynamicToggle);
    emitted.current = value;
    updateApiField(api.id, field, value);
  };
  return <div className={ui.form}><p className={ui.help}>{multipart ? "Configure the parts the API expects. Add the actual file when running the saved tool." : description}</p><ApiFieldsEditor label={title} rows={rows} dynamic={showDynamicToggle} onChange={change} bodyMode={isBody ? api.bodyMode || "json" : undefined} onBodyModeChange={isBody ? (mode) => updateApiField(api.id, "bodyMode", mode) : undefined} /></div>;
};
