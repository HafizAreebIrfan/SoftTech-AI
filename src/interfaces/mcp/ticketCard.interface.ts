export interface TicketInfo {
  /** Issue key; null when the record has no key. */
  key: string | null;
  typeName: string | null;
  typeIconUrl: string | null;
  summary: string;
  status: string | null;
  statusTone: "done" | "progress" | "blocked" | "todo";
  priority: string | null;
  priorityTone: "high" | "medium" | "low";
  assigneeName: string | null;
  assigneeAvatarUrl: string | null;
  reporterName: string | null;
  dueDate: string | null;
  dueOverdue: boolean;
  createdLabel: string | null;
  updatedLabel: string | null;
  description: string | null;
  labels: string[];
  extraSpecs: Array<{ label: string; value: string }>;
}

export interface TicketCardProps {
  info: TicketInfo;
}
