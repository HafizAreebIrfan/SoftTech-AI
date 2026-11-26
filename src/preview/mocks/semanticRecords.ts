import type { McpToolResultPayload } from "../../domain/entities/GenericWidget";

export const workItemPayload: McpToolResultPayload = {
  structuredContent: {
    title: "Work items · synthetic preview",
    data: [
      {
        id: "item-1",
        key: "OPS-18",
        fields: {
          summary: "Review the access request",
          status: { name: "In review" },
          priority: { name: "High" },
          assignee: { displayName: "Morgan Lee" },
          labels: ["security", "access"],
          description: {
            type: "doc",
            content: [{
              type: "paragraph",
              content: [{ type: "text", text: "Check the requested permissions and document the decision." }],
            }],
          },
        },
        url: "https://workspace.example/items/OPS-18",
      },
      {
        id: "item-2",
        reference: "Task 204",
        subject: "Prepare release notes",
        state: "Open",
        assignedTo: { name: "Alex" },
        deadline: "2026-12-10",
        description: "Summarize the completed changes for the release.",
        tags: ["release"],
      },
    ],
    collection: { layout: "catalog", fields: [], total: 2 },
    metadata: { uiEnabled: true },
  },
};

const document = {
  id: "doc-17",
  title: "Incident report",
  type: "page",
  status: "draft",
  author: { displayName: "Morgan Lee" },
  body: {
    storage: {
      value: "<h2>Summary</h2><p>The report contains findings returned by the company tool.</p><h2>Next actions</h2><p>Review the investigation and follow up with the owner.</p>",
      representation: "storage",
    },
  },
  _links: { base: "https://workspace.example", webui: "/documents/doc-17" },
};
const documentPayload = (operation: Record<string, unknown>): McpToolResultPayload => ({
  structuredContent: {
    title: "Document result · synthetic preview",
    data: { ...operation, data: document } as any,
    collection: { layout: "catalog", fields: [] },
    metadata: { uiEnabled: true },
  },
});
export const documentCreatedPayload = documentPayload({ operation: "create", success: true });
export const documentPendingPayload = documentPayload({ operation: "create", success: true, status: "accepted" });
export const documentReturnedPayload = documentPayload({});
