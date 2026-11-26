import createDOMPurify from "dompurify";
import { richText, safeRecordUrl, semanticValue, type SemanticField } from "./recordSemantics";

export type DocumentContent = { format: "html" | "text"; value: string; representation?: string };
const object = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
export const DOCUMENT_MAX_LENGTH = 250000;

function structuredHtml(value: unknown): string | null {
  let count = 0;
  const walk = (node: unknown, depth = 0): string => {
    if (depth > 16 || ++count > 5000) return "";
    if (typeof node === "string") return escape(node);
    if (Array.isArray(node)) return node.slice(0, 500).map((child) => walk(child, depth + 1)).join("");
    if (!object(node)) return "";
    let text = typeof node.text === "string" ? escape(node.text) : walk(node.content ?? node.children, depth + 1);
    if (Array.isArray(node.marks)) for (const mark of node.marks) {
      if (!object(mark)) continue;
      const tags: Record<string, string> = { strong: "strong", bold: "strong", em: "em", italic: "em", underline: "u", strike: "s", code: "code" };
      const tag = tags[String(mark.type)];
      if (tag) text = `<${tag}>${text}</${tag}>`;
      else if (mark.type === "link" && object(mark.attrs) && typeof mark.attrs.href === "string") text = `<a href="${escape(mark.attrs.href)}">${text}</a>`;
    }
    const tags: Record<string, string> = { paragraph: "p", bulletList: "ul", orderedList: "ol", listItem: "li", table: "table", tableRow: "tr", tableHeader: "th", tableCell: "td", blockquote: "blockquote", blockQuote: "blockquote", codeBlock: "pre" };
    if (node.type === "hardBreak" || node.type === "hard_break") return "<br>";
    if (node.type === "rule") return "<hr>";
    if (node.type === "heading") {
      const level = object(node.attrs) && Number.isInteger(node.attrs.level) ? Math.min(6, Math.max(1, Number(node.attrs.level))) : 2;
      return `<h${level}>${text}</h${level}>`;
    }
    const tag = tags[String(node.type)];
    let attrs = "";
    if (["th", "td"].includes(tag) && object(node.attrs)) for (const name of ["colspan", "rowspan"]) {
      const number = Number(node.attrs[name]);
      if (Number.isInteger(number) && number > 0 && number <= 20) attrs += ` ${name}="${number}"`;
    }
    return tag ? `<${tag}${attrs}>${text}</${tag}>` : text;
  };
  const html = walk(value);
  return html || null;
}

export function extractDocumentContent(record: unknown, fields: SemanticField[] = []): DocumentContent | null {
  const raw = semanticValue(record, fields, ["body", "content", "documentBody", "markdown", "html", "storage", "description"], ["document_body", "content", "description"]);
  const unpack = (value: unknown, depth = 0): DocumentContent | null => {
    if (depth > 6) return null;
    if (typeof value === "string") {
      if (!value.trim()) return null;
      return { format: /<\/?[a-z][\s\S]*>/i.test(value) ? "html" : "text", value: value.slice(0, DOCUMENT_MAX_LENGTH) };
    }
    if (!object(value)) return null;
    for (const representation of ["storage", "html", "view", "export_view"]) if (object(value[representation]) && typeof value[representation].value === "string") {
      return { format: "html", value: String(value[representation].value).slice(0, DOCUMENT_MAX_LENGTH), representation };
    }
    if (typeof value.value === "string") return { format: ["storage", "html", "view", "export_view"].includes(String(value.representation)) ? "html" : /<\/?[a-z][\s\S]*>/i.test(value.value) ? "html" : "text", value: value.value.slice(0, DOCUMENT_MAX_LENGTH), representation: typeof value.representation === "string" ? value.representation : undefined };
    if (value.type === "doc" || Array.isArray(value.content) || Array.isArray(value.children)) {
      const html = structuredHtml(value);
      return html ? { format: "html", value: html.slice(0, DOCUMENT_MAX_LENGTH), representation: "structured" } : null;
    }
    for (const key of ["body", "content", "plainText", "markdown", "html", "storage"]) if (value[key] !== undefined) {
      const content = unpack(value[key], depth + 1);
      if (content) return content;
    }
    return null;
  };
  return unpack(raw);
}

export const DOCUMENT_TAGS = ["p", "div", "span", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "blockquote", "pre", "code", "br", "hr", "a"];

export function sanitizeDocumentHtml(html: string, base?: string): string {
  if (typeof window === "undefined" || !window.document) return escape(richText(html, DOCUMENT_MAX_LENGTH) || "");
  const normalizedHtml = html.replace(/\b(?:ac:)?local-id="[^"<>]*"/gi, "");
  const purifier = createDOMPurify(window);
  const sanitized = purifier.sanitize(normalizedHtml.slice(0, DOCUMENT_MAX_LENGTH), {
    ALLOWED_TAGS: DOCUMENT_TAGS,
    ALLOWED_ATTR: ["href", "title", "colspan", "rowspan", "scope", "start"],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    FORBID_TAGS: ["script", "style", "iframe", "object", "embed", "form", "input", "button", "svg", "math"],
  });
  const template = window.document.createElement("template");
  template.innerHTML = sanitized;
  for (const link of template.content.querySelectorAll("a")) {
    const url = safeRecordUrl(link.getAttribute("href"), base);
    if (url) { link.setAttribute("href", url); link.setAttribute("target", "_blank"); link.setAttribute("rel", "noopener noreferrer"); }
    else link.removeAttribute("href");
  }
  for (const cell of template.content.querySelectorAll("[colspan],[rowspan]")) for (const name of ["colspan", "rowspan"]) {
    if (!cell.hasAttribute(name)) continue;
    const number = Number(cell.getAttribute(name));
    if (!Number.isInteger(number) || number < 1 || number > 20) cell.removeAttribute(name);
  }
  return template.innerHTML;
}

export function equivalentDocumentHtml(left: string, right: string, base?: string): boolean {
  const canonical = (value: string) => {
    const html = sanitizeDocumentHtml(value, base);
    if (typeof window === "undefined" || !window.document) return html;
    const template = window.document.createElement("template");
    template.innerHTML = html;
    for (const element of template.content.querySelectorAll("b,i")) {
      const replacement = window.document.createElement(element.tagName.toLowerCase() === "b" ? "strong" : "em");
      replacement.append(...Array.from(element.childNodes));
      element.replaceWith(replacement);
    }
    for (const element of template.content.querySelectorAll("p")) {
      if (["TD", "TH", "LI"].includes(element.parentElement?.tagName || "") && element.parentElement?.children.length === 1) element.replaceWith(...Array.from(element.childNodes));
    }
    for (const element of template.content.querySelectorAll("*")) {
      element.removeAttribute("target"); element.removeAttribute("rel"); element.removeAttribute("title");
    }
    return template.innerHTML.replace(/>\s+</g, "><").trim();
  };
  return canonical(left) === canonical(right);
}

export function isSimpleDocumentHtml(html: string): boolean {
  if (html.length > DOCUMENT_MAX_LENGTH) return false;
  for (const match of html.matchAll(/<\/?([a-zA-Z][a-zA-Z0-9:-]*)\b([^>]*)>/g)) {
    if (!DOCUMENT_TAGS.includes(match[1].toLowerCase())) return false;
    const attributes = match[2].replace(/\/\s*$/, "");
    for (const attribute of attributes.matchAll(/([a-zA-Z_:][a-zA-Z0-9_:.-]*)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s]+)/g)) {
      if (!["href", "title", "colspan", "rowspan", "scope", "start", "local-id", "ac:local-id", "data-layout", "target", "rel"].includes(attribute[1].toLowerCase())) return false;
    }
  }
  return true;
}
