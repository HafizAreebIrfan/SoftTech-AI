import { descriptorText, safeRecordUrl, type SemanticField } from "./recordSemantics";

type Row = Record<string, unknown>;
const object = (value: unknown): Row | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Row : undefined;
const variants = (row: Row) => [["", row], ["fields.", object(row.fields)], ["properties.", object(row.properties)], ["attributes.", object(row.attributes)]] as const;
const normalized = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9.]/g, "");

type Reference = { identifier: string | null; title: string | null; status: string | null; priority: string | null; href: string | null };
const reference = (value: unknown): Reference | undefined => {
  const row = object(value);
  if (!row) {
    if (typeof value !== "string" && typeof value !== "number") return;
    const identifier = descriptorText(value);
    return identifier ? { identifier, title: null, status: null, priority: null, href: null } : undefined;
  }
  const fields = object(row.fields);
  const identifier = descriptorText(row.key ?? row.issueKey ?? row.ticketKey ?? row.reference ?? row.number ?? row.id ?? row._id);
  const title = descriptorText(row.summary ?? row.title ?? fields?.summary ?? fields?.title ?? row.name);
  if (!identifier && !title) return;
  return {
    identifier, title,
    status: descriptorText(row.status ?? row.state ?? fields?.status),
    priority: descriptorText(row.priority ?? row.severity ?? fields?.priority),
    href: safeRecordUrl(row.webUrl ?? row.browserUrl ?? row.htmlUrl ?? row.publicUrl ?? row.permalink ?? row.url),
  };
};

export function readWorkItemRelationships(record: unknown, fields: SemanticField[], self?: string | null) {
  const row = object(record);
  const linked: Reference[] = [];
  let parent: Reference | undefined;
  if (!row) return { parent, linked };
  const hidden = fields.filter((field) => field.hidden).map((field) => normalized(field.path || field.key));
  // Do not derive relationships by recursively scanning a child ticket or a caption wrapper.
  const mayRead = (path: string) => {
    const lookup = normalized(path);
    return !hidden.some((field) => field === lookup || lookup.startsWith(`${field}.`) || field.startsWith(`${lookup}.`) || field === lookup.split(".").at(-1));
  };
  const seen = new Set<string>();
  const add = (value: unknown) => {
    const item = reference(value);
    const identity = item?.identifier ?? item?.title;
    if (!item || !identity || linked.length >= 30) return;
    const key = identity.toLowerCase();
    if (seen.has(key) || key === self?.toLowerCase()) return;
    seen.add(key);
    linked.push(item);
  };
  for (const [prefix, data] of variants(row)) {
    if (!data) continue;
    for (const key of ["parent", "parentTicket", "parentIssue", "parentKey", "parentId"]) {
      if (!parent && Object.hasOwn(data, key) && mayRead(`${prefix}${key}`)) parent = reference(data[key]);
    }
    for (const key of ["linkedTickets", "linkedIssues", "linkedWorkItems", "subtasks", "childTickets", "issuelinks", "issueLinks"]) {
      const values = data[key];
      if (!Object.hasOwn(data, key) || !Array.isArray(values) || !mayRead(`${prefix}${key}`)) continue;
      for (const value of values.slice(0, 30)) {
        const link = object(value);
        if (link?.inwardIssue || link?.outwardIssue) {
          add(link.inwardIssue);
          add(link.outwardIssue);
        } else add(value);
      }
    }
  }
  if (self && parent?.identifier?.toLowerCase() === self.toLowerCase()) parent = undefined;
  return { parent, linked: parent?.identifier ? linked.filter((item) => item.identifier?.toLowerCase() !== parent?.identifier?.toLowerCase()) : linked };
}

export function workItemStatusTone(status: string | null) {
  const label = status?.trim().toLowerCase() ?? "";
  if (/^(blocked|failed|rejected)$/.test(label)) return "blocked";
  if (/^(resolved|closed|done|complete[d]?)$/.test(label)) return "done";
  if (/^(in progress|in review|active|doing)$/.test(label)) return "active";
  if (/^(pending|waiting|on hold)$/.test(label)) return "pending";
  return "neutral";
}
