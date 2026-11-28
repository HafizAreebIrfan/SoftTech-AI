import type { FieldSchema, McpToolResultPayload } from "../../domain/entities/GenericWidget";

export type TicketPreviewScenario = "list" | "detail" | "empty" | "pending" | "failure";
export interface PreviewTicket {
  id: string;
  key: string;
  summary: string;
  status: string;
  priority: string;
  issueType: string;
  assignee: string | null;
  reporter: string;
  dueDate: string | null;
  description: string;
  labels: string[];
  createdAt: string;
  updatedAt: string;
}

export const TICKET_PREVIEW_TOOLS = {
  list: "preview_tickets_list",
  detail: "preview_tickets_detail",
  create: "preview_tickets_create",
  update: "preview_tickets_update",
  delete: "preview_tickets_delete",
} as const;

const statuses = ["To do", "In progress", "In review", "Pending", "Blocked", "Resolved", "Closed", "Draft"];
export const TICKET_PREVIEW_FIELDS: Array<FieldSchema & { options?: string[] }> = [
  { key: "summary", label: "Summary", type: "text", primary: true, searchable: true, uiRole: "title" },
  { key: "key", label: "Reference", type: "text", searchable: true, uiRole: "identifier" },
  { key: "status", label: "Status", type: "status", filterable: true, options: statuses, uiRole: "status" },
  { key: "priority", label: "Priority", type: "text", options: ["Critical", "High", "Medium", "Low"], uiRole: "priority" },
  { key: "issueType", label: "Work-item type", type: "text", options: ["Bug", "Task", "Incident", "Request"] },
  { key: "assignee", label: "Assignee", type: "text", uiRole: "assignee" },
  { key: "reporter", label: "Reporter", type: "text", uiRole: "author" },
  { key: "dueDate", label: "Due date", type: "date", uiRole: "due_date" },
  { key: "description", label: "Description", type: "text", uiRole: "description" },
  { key: "labels", label: "Labels", type: "array", uiRole: "labels" },
];

const createdAt = "2026-10-29T09:30:00.000Z";
const updatedAt = "2026-10-31T14:15:00.000Z";
const ticket = (number: number, values: Omit<PreviewTicket, "id" | "key" | "createdAt" | "updatedAt">): PreviewTicket => ({
  id: `preview-ticket-${number}`, key: `TRACK-${number}`, createdAt, updatedAt, ...values,
});

export const TICKET_PREVIEW_RECORDS: PreviewTicket[] = [
  ticket(101, { summary: "Session refresh returns users to the sign-in screen", status: "In progress", priority: "High", issueType: "Bug", assignee: "Morgan Lee", reporter: "Alex Chen", dueDate: "2026-11-12", labels: ["authentication", "web"], description: "Steps to reproduce\n1. Sign in and leave the workspace open.\n2. Refresh the session after the token expires.\n3. Open a saved workspace link.\n\nExpected behavior\nThe session refreshes and the workspace stays available.\n\nObserved behavior\nThe browser returns to sign-in. This is synthetic test data, not a production incident." }),
  ticket(102, { summary: "Review permissions for a newly connected team", status: "To do", priority: "Medium", issueType: "Request", assignee: null, reporter: "Sam Rivera", dueDate: "2026-11-15", labels: ["permissions"], description: "Review the requested read and write permissions before approving access. No approval is performed by this preview." }),
  ticket(103, { summary: "Report export requires a larger attachment limit", status: "Pending", priority: "Low", issueType: "Request", assignee: "Jamie Park", reporter: "Noor Ali", dueDate: null, labels: ["reports", "export"], description: "Waiting for clarification of the supported file size. Pending records should remain visible in Record view." }),
  ticket(104, { summary: "Document search index is waiting for a dependency", status: "Blocked", priority: "Critical", issueType: "Incident", assignee: "Alex Chen", reporter: "Morgan Lee", dueDate: "2026-11-10", labels: ["search", "dependency"], description: "The index cannot be rebuilt until the upstream dependency is available. The displayed status is a work-item state, not an operation receipt." }),
  ticket(105, { summary: "Mobile table headings overlap the ticket title", status: "In review", priority: "Medium", issueType: "Bug", assignee: "Sam Rivera", reporter: "Jamie Park", dueDate: "2026-11-18", labels: ["mobile", "accessibility"], description: "Check at narrow viewport widths, with a long title and translated column labels. Verify keyboard navigation and the local detail view." }),
  ticket(106, { summary: "Prepare onboarding documentation for developers", status: "Draft", priority: "Low", issueType: "Task", assignee: null, reporter: "Noor Ali", dueDate: null, labels: ["documentation"], description: "Outline the connector setup and explain the distinction between returned documents and confirmed creation. Draft work items must remain visible in Record view." }),
  ticket(107, { summary: "Validate empty API responses in the activity panel", status: "Resolved", priority: "High", issueType: "Bug", assignee: "Morgan Lee", reporter: "Sam Rivera", dueDate: "2026-11-09", labels: ["api", "regression"], description: "The synthetic fix was reviewed and the test case is ready for a regression run. This example does not claim a real company issue was resolved." }),
  ticket(108, { summary: "Archive the previous release checklist", status: "Closed", priority: "Low", issueType: "Task", assignee: "Jamie Park", reporter: "Alex Chen", dueDate: null, labels: ["release"], description: "Keep the completed checklist readable without presenting it as a product or purchase." }),
];

function payload(records: PreviewTicket[], scenario: TicketPreviewScenario, receipt?: { action: string; outcome: string; message: string }): McpToolResultPayload {
  const detailed = scenario === "detail" && records.length > 0 ? [{
    id: records[0].id,
    key: records[0].key,
    $status: "Status",
    $title: "Summary",
    editableDescription: records[0].description,
    renderedFields: { summary: null, status: null, priority: null, assignee: null, labels: null, description: "<p>Display-only description.</p>" },
    names: { summary: "Summary", status: "Status", priority: "Priority", assignee: "Assignee", labels: "Labels" },
    schema: { priority: { type: "priority" }, assignee: { type: "user" }, labels: { type: "array" } },
    fields: {
      summary: records[0].summary,
      status: { name: records[0].status },
      priority: { name: records[0].priority },
      issueType: { name: records[0].issueType },
      assignee: records[0].assignee ? { displayName: records[0].assignee } : null,
      reporter: { displayName: records[0].reporter },
      dueDate: records[0].dueDate,
      created: records[0].createdAt,
      updated: records[0].updatedAt,
      labels: records[0].labels,
      parent: { key: "TRACK-090", fields: { summary: "Make account sessions more reliable" } },
      issuelinks: [
        { outwardIssue: { key: "TRACK-109", fields: { summary: "Keep a workspace link after signing back in", priority: { name: "High" }, status: { name: "In review" } } } },
        { inwardIssue: { key: "TRACK-110", fields: { summary: "Show when a session has expired", priority: { name: "Medium" }, status: { name: "Resolved" } } } },
        { outwardIssue: { key: "TRACK-111", fields: { summary: "Verify refresh on a second device", priority: { name: "Medium" }, status: { name: "In review" } } } },
      ],
      description: { type: "doc", content: records[0].description.split("\n\n").map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) },
    },
  }] : records;
  return {
    structuredContent: {
      title: scenario === "detail" ? "Ticket details · preview" : scenario === "empty" ? "Ticket search · empty preview" : "Ticket management · preview",
      subtitle: "Synthetic MCP response. No live server or company data is used.",
      data: structuredClone(detailed.map((record) => ({ ...record }))),
      collection: { entity: "work_items", itemLabel: "ticket", purpose: "work-item", layout: "work-items", fields: scenario === "detail" ? [{ key: "key", label: "Reference", path: "key", type: "text", uiRole: "title" }, { key: "description", label: "Description", path: "renderedFields.description", type: "text", uiRole: "description" }] : structuredClone(TICKET_PREVIEW_FIELDS), total: detailed.length },
      capabilities: { canRead: true, canSearch: true, canSort: true, canCreate: scenario === "list", canUpdate: scenario !== "empty", canDelete: scenario === "list" },
      actions: scenario !== "empty" ? [
        { id: "view", label: "View ticket", tool: TICKET_PREVIEW_TOOLS.detail, requiresItem: true },
        ...(scenario === "list" ? [{ id: "create", label: "Create ticket", tool: TICKET_PREVIEW_TOOLS.create }] : []),
        { id: "update", label: "Update ticket", tool: TICKET_PREVIEW_TOOLS.update, requiresItem: true, edit: {
          identifiers: [{ inputName: "id", recordKeys: ["id"] }],
          fields: [
            { role: "status", label: "Status", inputName: "status", format: "text", ...(scenario === "detail" ? { sourceKey: "name" } : {}), options: statuses.map((value) => ({ label: value, value })) },
            { role: "assignee", label: "Assignee", inputName: "assignee", format: "text", ...(scenario === "detail" ? { sourceKey: "displayName" } : {}), options: ["Morgan Lee", "Jamie Park", "Alex Chen", "Sam Rivera", "Noor Ali"].map((value) => ({ label: value, value })) },
            { role: "description", label: "Description", inputName: "description", format: "text", ...(scenario === "detail" ? { recordPath: "editableDescription" } : {}) },
          ],
          refresh: { tool: TICKET_PREVIEW_TOOLS.detail, identifiers: [{ inputName: "id", recordKeys: ["id"] }] },
        } },
        ...(scenario === "list" ? [{ id: "delete", label: "Delete ticket", tool: TICKET_PREVIEW_TOOLS.delete, requiresItem: true, requiresConfirmation: true, confirmationMessage: "Delete this synthetic ticket from the local preview?" }] : []),
      ] : [],
      metadata: { uiEnabled: true, mapEnabled: false, previewOnly: true, previewScenario: scenario, ...(receipt ? { operationReceipt: receipt } : {}) },
    },
  };
}

export const ticketManagementPayload = payload(TICKET_PREVIEW_RECORDS, "list");
export const ticketDetailPayload = payload(TICKET_PREVIEW_RECORDS.slice(0, 1), "detail");
export const ticketEmptyPayload = payload([], "empty");
export const ticketPendingPayload = payload(TICKET_PREVIEW_RECORDS.slice(0, 1), "pending");
export const ticketFailurePayload = payload(TICKET_PREVIEW_RECORDS.slice(0, 1), "failure");

export function createTicketPreviewSession(scenario: TicketPreviewScenario = "list") {
  const initialRecords = scenario === "empty" ? [] : ["pending", "failure"].includes(scenario) ? TICKET_PREVIEW_RECORDS.slice(0, 1) : TICKET_PREVIEW_RECORDS;
  let records = structuredClone(initialRecords);
  let nextId = 109;
  const text = (value: unknown, fallback: string, max = 500): string => typeof value === "string" && value.trim() ? value.trim().slice(0, max) : fallback;
  const labels = (value: unknown, fallback: string[]) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").slice(0, 20) : typeof value === "string" ? value.split(/[,;|]/).map((item) => item.trim()).filter(Boolean).slice(0, 20) : fallback;
  return {
    reset() { records = structuredClone(initialRecords); nextId = 109; },
    snapshot() { return payload(records, scenario); },
    call(toolName: string, input: Record<string, unknown> = {}): McpToolResultPayload | null {
      if (!Object.values(TICKET_PREVIEW_TOOLS).includes(toolName as typeof TICKET_PREVIEW_TOOLS[keyof typeof TICKET_PREVIEW_TOOLS])) return null;
      if (toolName === TICKET_PREVIEW_TOOLS.list) return payload(records, "list");
      const id = text(input.id ?? input._id, "");
      const index = records.findIndex((record) => record.id === id);
      if (toolName !== TICKET_PREVIEW_TOOLS.create && index < 0) throw new Error("This synthetic ticket does not exist in the current preview.");
      if (toolName === TICKET_PREVIEW_TOOLS.detail) return payload([records[index]], "detail");
      if (toolName === TICKET_PREVIEW_TOOLS.update && ["pending", "failure"].includes(scenario)) return payload(records, scenario, { action: "update", outcome: scenario === "pending" ? "pending" : "failed", message: scenario === "pending" ? "Synthetic request pending; the record is unchanged." : "Synthetic update rejected; the record is unchanged." });
      if (toolName === TICKET_PREVIEW_TOOLS.delete) {
        records = records.filter((record) => record.id !== id);
        return payload(records, "list", { action: "delete", outcome: "confirmed", message: "Synthetic ticket deleted in memory only." });
      }
      const isCreate = toolName === TICKET_PREVIEW_TOOLS.create;
      const baseline = isCreate ? ticket(nextId, { summary: "", status: "To do", priority: "Medium", issueType: "Task", assignee: null, reporter: "Preview developer", dueDate: null, description: "", labels: [] }) : records[index];
      const summary = text(input.summary, baseline.summary);
      if (!summary) throw new Error("Enter a summary for the synthetic ticket.");
      const next: PreviewTicket = {
        ...baseline,
        summary,
        status: text(input.status, baseline.status, 60),
        priority: text(input.priority, baseline.priority, 60),
        issueType: text(input.issueType, baseline.issueType, 60),
        assignee: input.assignee === null || input.assignee === "" ? null : text(input.assignee, baseline.assignee || "", 100) || null,
        reporter: text(input.reporter, baseline.reporter, 100),
        dueDate: input.dueDate === null || input.dueDate === "" ? null : text(input.dueDate, baseline.dueDate || "", 30) || null,
        description: text(input.description, baseline.description, 16000),
        labels: labels(input.labels, baseline.labels),
      };
      if (isCreate) { nextId++; records = [next, ...records]; }
      else records = records.map((record, recordIndex) => recordIndex === index ? next : record);
      return payload(records, "list", { action: isCreate ? "create" : "update", outcome: "confirmed", message: `Synthetic ticket ${isCreate ? "created" : "updated"} in memory only.` });
    },
  };
}
