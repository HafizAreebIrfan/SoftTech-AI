import { useEffect, useRef, useState } from "react";
import type { PostmanTableEditorProps } from "../../../interfaces/auth/signup.interface";
import { parseJsonToRows, rowsToJsonStr } from "../../../infrastructure/store/signupStore";
import { ApiFieldsEditor } from "../api/ApiFieldsEditor";
import type { ApiFieldRow } from "../../../utils/mcp/apiFieldRows";
import ui from "../../../styles/workspace.module.css";

export const PostmanTableEditor = ({ api, field, title, description, showDynamicToggle = true, updateApiField }: PostmanTableEditorProps) => {
  const json = api[field] || "";
  const emitted = useRef<string | null>(null);
  const [rows, setRows] = useState<ApiFieldRow[]>(() => parseJsonToRows(json, showDynamicToggle).filter((row) => row.key).map((row) => ({ ...row })));
  useEffect(() => {
    if (emitted.current === json) { emitted.current = null; return; }
    setRows(parseJsonToRows(json, showDynamicToggle).filter((row) => row.key).map((row) => ({ ...row })));
  }, [api.id, field, json, showDynamicToggle]);
  const change = (next: ApiFieldRow[]) => {
    setRows(next);
    const serializable = next.filter((row) => row.key.trim()).map((row, index) => ({ id: `row-${index}`, key: row.key, value: typeof row.value === "string" ? row.value : row.value === undefined ? "" : JSON.stringify(row.value), isDynamic: row.isDynamic !== false }));
    const value = rowsToJsonStr(serializable, showDynamicToggle);
    emitted.current = value;
    updateApiField(api.id, field, value);
  };
  return <div className={ui.form}><p className={ui.help}>{description}</p><ApiFieldsEditor label={title} rows={rows} dynamic={showDynamicToggle} onChange={change} /></div>;
};
