import { DOCUMENT_MAX_LENGTH } from "./documentContent";
import { safeRecordUrl } from "./recordSemantics";

export function documentSourceIsSafe(html: string, base?: string): boolean {
  if (html.length > DOCUMENT_MAX_LENGTH) return false;
  if (typeof window === "undefined" || !window.document) return !/<(?:script|style|iframe|object|embed|form|input|svg|math)\b|\bon[a-z]+\s*=|javascript:/i.test(html);
  const template = window.document.createElement("template");
  template.innerHTML = html;
  for (const element of template.content.querySelectorAll("*")) {
    if (["script", "style", "iframe", "object", "embed", "form", "input", "button", "svg", "math"].includes(element.tagName.toLowerCase())) return false;
    for (const attribute of Array.from(element.attributes)) {
      if (/^on/i.test(attribute.name) || ["srcdoc", "formaction"].includes(attribute.name.toLowerCase())) return false;
      if (["href", "src"].includes(attribute.name.toLowerCase()) && !safeRecordUrl(attribute.value, base)) return false;
      if (attribute.name.toLowerCase() === "style" && /url\s*\(|expression\s*\(|javascript:/i.test(attribute.value)) return false;
    }
  }
  return true;
}
