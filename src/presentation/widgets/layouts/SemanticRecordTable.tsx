import { useId, useState } from "react";
import type { SemanticRecordTableProps } from "../../../interfaces/mcp/documentWidget.interface";
import styles from "../../../styles/semanticRecords.module.css";

const columns = [
  { key: "identifier", label: "Reference" },
  { key: "title", label: "Title" },
  { key: "status", label: "Status" },
  { key: "priority", label: "Priority" },
  { key: "owner", label: "Assignee" },
  { key: "author", label: "Author" },
  { key: "due", label: "Due" },
] as const;

export function SemanticRecordTable({ items, onOpen, editable = false }: SemanticRecordTableProps) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const id = useId();
  const filtered = items.map((item, index) => ({ item, index })).filter(({ item }) =>
    [...columns.map(({ key }) => item[key]), item.body, ...item.labels].some((value) => value?.toLowerCase().includes(search.trim().toLowerCase())),
  );
  const visibleColumns = columns.filter(({ key }) => key === "title" || items.some((item) => item[key] !== null));
  const pages = Math.max(1, Math.ceil(filtered.length / 10));
  const currentPage = Math.min(page, pages - 1);
  const shown = filtered.slice(currentPage * 10, currentPage * 10 + 10);
  return <div className={styles.tablePanel}>
    <label className={styles.search} htmlFor={id}>Search returned records<input id={id} type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} /></label>
    <div className={styles.tableScroll} role="region" aria-label="Returned records table" tabIndex={0}>
      <table className={styles.table}>
        <caption>Returned record details</caption>
        <thead><tr>{visibleColumns.map(({ key, label }) => <th key={key} scope="col">{label}</th>)}</tr></thead>
        <tbody>{shown.map(({ item, index }) => <tr key={`${item.identifier || "record"}:${index}`}>{visibleColumns.map(({ key }) =>
          key === "title" ? <th scope="row" key={key}><button type="button" className={styles.expand} onClick={() => onOpen(index)}>{item.title}</button></th> : <td key={key}>{item[key] || "Not recorded"}</td>,
        )}</tr>)}{!shown.length && <tr><td colSpan={visibleColumns.length}>No returned records match this search.</td></tr>}</tbody>
      </table>
    </div>
    <div className={styles.tablePagination}><button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous records</button><span>Page {currentPage + 1} of {pages} · {filtered.length} matching records</span><button type="button" disabled={currentPage + 1 >= pages} onClick={() => setPage(currentPage + 1)}>Next records</button></div>
    <p className={styles.note}>{editable ? "Open a document to read its content and use the supported edit controls." : "This table displays returned records only. Editable fields were not supplied; no changes are submitted here."}</p>
  </div>;
}
