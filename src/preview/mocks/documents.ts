import type { McpToolResultPayload, WidgetDocumentEditContract } from "../../domain/entities/GenericWidget";

export const DOCUMENT_PREVIEW_TOOLS = { list: "preview_documents_list", read: "preview_documents_read", update: "preview_documents_update" } as const;
export const DOCUMENT_PREVIEW_EDIT: WidgetDocumentEditContract = {
  identifiers: [{ inputName: "pageId", recordKeys: ["id"] }],
  body: { inputName: "body", valuePath: "value", representation: "storage", representationPath: "representation", format: "html" },
  bindings: [
    { inputName: "id", role: "identifier", recordKeys: ["id"] },
    { inputName: "title", role: "title", recordKeys: ["title"] },
    { inputName: "status", role: "status", recordKeys: ["status"] },
    { inputName: "version", role: "version", recordKeys: ["version.number"], valuePath: "number", increment: 1 },
  ],
  refresh: { tool: DOCUMENT_PREVIEW_TOOLS.read, identifiers: [{ inputName: "pageId", recordKeys: ["id"] }], arguments: { "body-format": "storage" } },
};
const originals = [
  { id: "document-1", title: "Release investigation report", status: "current", version: { number: 1 }, body: { storage: { representation: "storage", value: "<h1>Release investigation</h1><p><strong>Summary:</strong> Synthetic document content used to test formatting and safe editing.</p><h2>Findings</h2><ul><li>The title and body are returned data.</li><li>Updates require the current version.</li></ul><table><thead><tr><th>Area</th><th>State</th></tr></thead><tbody><tr><td>Read flow</td><td><strong>Verified locally</strong></td></tr><tr><td>Live connector</td><td>Not tested</td></tr></tbody></table><h2>Next actions</h2><ol><li>Review the returned record.</li><li>Save the requested change once.</li></ol>" } }, _links: { base: "https://workspace.example", webui: "/documents/document-1" } },
  { id: "document-2", title: "Deployment checklist", status: "current", version: { number: 3 }, body: { storage: { representation: "storage", value: "<h2>Checklist</h2><p><em>Preview only.</em> No deployment is performed.</p><ul><li>Build the widget.</li><li>Verify the resource.</li></ul>" } }, _links: { base: "https://workspace.example", webui: "/documents/document-2" } },
];
function payload(records: typeof originals, receipt?: Record<string, any>): McpToolResultPayload {
  return { structuredContent: { title: "Document preview", subtitle: "Synthetic only", data: structuredClone(records), collection: { entity: "documents", purpose: "document", layout: "documents", fields: [{ key: "title", type: "text", label: "Title", uiRole: "title" }, { key: "body", type: "object", label: "Content", uiRole: "document_body" }, { key: "status", type: "status", label: "Status", uiRole: "status" }] }, actions: [{ id: "view_details", label: "Read document", tool: DOCUMENT_PREVIEW_TOOLS.read, requiresItem: true }, { id: "update", label: "Edit document", tool: DOCUMENT_PREVIEW_TOOLS.update, documentEdit: DOCUMENT_PREVIEW_EDIT, requiresItem: true }], metadata: { previewOnly: true, uiEnabled: true, ...(receipt ? { operationReceipt: receipt } : {}) } } };
}
export const documentListPayload = payload(originals);
export function createDocumentPreviewSession() {
  let records = structuredClone(originals);
  return {
    snapshot: () => payload(records),
    call(tool: string, args: Record<string, any>) {
      if (tool === DOCUMENT_PREVIEW_TOOLS.list) return payload(records);
      const index = records.findIndex((record) => record.id === (args.pageId ?? args.id));
      if (index < 0) throw new Error("Select a returned preview document.");
      if (tool === DOCUMENT_PREVIEW_TOOLS.read) return payload([records[index]]);
      if (tool !== DOCUMENT_PREVIEW_TOOLS.update) throw new Error("This local document tool is not registered.");
      const record = records[index];
      if (args.id !== record.id || args.version?.number !== record.version.number + 1) throw new Error("Document identity or version changed.");
      if (typeof args.body?.value !== "string" || args.body.representation !== "storage") throw new Error("Use the supported storage document body.");
      records[index] = { ...record, title: args.title, status: args.status, version: { number: args.version.number }, body: { storage: args.body } };
      return payload([records[index]], { action: "update", outcome: "confirmed", message: "Synthetic document saved in memory." });
    },
  };
}
