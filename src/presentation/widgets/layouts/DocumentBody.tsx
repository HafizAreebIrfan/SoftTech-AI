import { useMemo } from "react";
import { extractDocumentContent, sanitizeDocumentHtml } from "../../../domain/widgets/documentContent";
import type { DocumentBodyProps } from "../../../interfaces/mcp/documentWidget.interface";
import { openExternalUrl } from "../../../utils/mcp/mcpAppBridge";
import styles from "../../../styles/document.module.css";

export function DocumentBody({ record, fields, baseUrl }: DocumentBodyProps) {
  const content = useMemo(() => extractDocumentContent(record, fields), [record, fields]);
  const html = useMemo(() => content?.format === "html" ? sanitizeDocumentHtml(content.value, baseUrl) : null, [content, baseUrl]);
  if (!content) return <p>No content was returned.</p>;
  return html !== null ? <div className={styles.document} dangerouslySetInnerHTML={{ __html: html }} onClick={(event) => {
    const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!target) return;
    event.preventDefault();
    const href = target.getAttribute("href");
    if (href) openExternalUrl(href);
  }} /> : <div className={styles.document}>{content.value.split(/\n\s*\n/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>;
}
