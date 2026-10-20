// =====================================================================
//  lib/activity.ts                                          Step 5.2
//  Turns the raw activity log into readable sentences:
//
//    activity_log row  {action: "update", entity_type: "task",
//                       details: {status: {from: "open", to: "done"}}}
//    becomes           "Sara Khan completed the task Collect letters"
//
//  WHERE THE DATA COMES FROM (all written by database triggers, so
//  nothing can be skipped or faked from the app):
//    activity_log           every insert / update / delete on tenders,
//                           tasks, documents, document versions, comments
//    tender_status_history  status changes WITH the note people typed
//
//  Status changes are shown from the status history (it has the note);
//  the matching "status" fields in activity_log are left out so nothing
//  appears twice.
//
//  Step 8.2: a tender archived by the daily retention rule (no person
//  in the log) reads "Retention rule archived the tender".
// =====================================================================

import { CATEGORY_LABELS, type DocumentCategory } from "@/lib/documents";
import { APP_TIMEZONE } from "@/lib/config";
import { formatDateTime, formatDay } from "@/lib/dates";
import { formatMoney, lostReasonLabel, STATUS_LABELS, type TenderStatus } from "@/lib/tenders";
import { PRIORITY_LABELS } from "@/lib/tender-input";

// ---------------------------------------------------------------------
// Input: rows as they come from Supabase
// ---------------------------------------------------------------------
type PersonRef = { full_name: string; email: string } | null;

// Shown as the "who" when the daily retention rule archived a tender
// (the database logs no person for it) — Step 8.2
const RETENTION_RULE: PersonRef = { full_name: "Retention rule", email: "" };
type Change = { from: unknown; to: unknown };

export type ActivityRow = {
  id: number;
  tender_id: string | null;
  action: "insert" | "update" | "delete";
  entity_type: string; // tender | task | document | document_version | comment
  entity_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
  actor: PersonRef;
};

export type StatusRow = {
  id: number;
  tender_id?: string | null;
  from_status: TenderStatus | null;
  to_status: TenderStatus;
  note: string | null;
  changed_at: string;
  changed_by: PersonRef;
};

// Current names of things (the log only stores names at the time)
export type Lookups = {
  tasks: Map<string, string>;     // task id → title
  documents: Map<string, string>; // document id → name
  versions: Map<string, { document_id: string; version_no: number; change_note: string | null }>;
  comments: Set<string>;          // ids of comments that still exist
  people: Map<string, string>;    // profile id → display name
  currency: (tenderId: string | null) => string; // for money values
};

// ---------------------------------------------------------------------
// Output: one line in the feed
// ---------------------------------------------------------------------
export type ActivityKind = "status" | "tender" | "task" | "document" | "comment";

export type FeedItem = {
  key: string;
  at: string;              // ISO time
  seq: number;             // order of rows written at the same moment
  day: string;             // "YYYY-MM-DD" in the company time zone
  time: string;            // "14:05"
  kind: ActivityKind;
  tenderId: string | null;
  actor: PersonRef;        // null = system / deleted user
  verb: string;            // "completed the task"
  target?: string;         // shown in bold: "Collect reference letters"
  status?: TenderStatus;   // status changes: shown as the coloured badge
  suffix?: string;         // " to Bilal Ahmed"
  lines?: string[];        // "Deadline: 20 Oct → 24 Oct"
  quote?: string;          // a note or a comment
  href?: string;           // where clicking the target goes
};

export const KIND_LABELS: Record<ActivityKind, string> = {
  status: "Status",
  tender: "Details",
  task: "Tasks",
  document: "Documents",
  comment: "Comments",
};

// ---------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------
const personName = (p: PersonRef) => (p ? p.full_name || p.email : null);

// "a, b and c"
function joinNatural(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

// Long text → first 160 characters
function shorten(text: unknown, max = 160): string | undefined {
  if (typeof text !== "string" || !text.trim()) return undefined;
  const t = text.trim();
  return t.length > max ? `${t.slice(0, max).trimEnd()}…` : t;
}

const changesOf = (row: ActivityRow) => (row.details ?? {}) as Record<string, Change>;
const summaryOf = (row: ActivityRow) => (typeof row.details?.summary === "string" ? row.details.summary : "");

// Date + time in the company time zone
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: APP_TIMEZONE, hour: "2-digit", minute: "2-digit" });
export const dayKey = (iso: string | Date) => dayFmt.format(new Date(iso));

// "Today", "Yesterday" or "12 Oct 2026"
export function dayLabel(day: string, now: Date = new Date()): string {
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getTime() - 24 * 3600 * 1000));
  if (day === today) return "Today";
  if (day === yesterday) return "Yesterday";
  return formatDay(day);
}

// ---------------------------------------------------------------------
// Field labels for tender and task changes
// ---------------------------------------------------------------------
type FieldRule = { label: string; show?: (v: unknown) => string; hideValues?: boolean };

function tenderFields(lookups: Lookups, tenderId: string | null): Record<string, FieldRule> {
  return {
    title: { label: "Title" },
    reference_no: { label: "Reference" },
    client_name: { label: "Client" },
    description: { label: "Description", hideValues: true },
    category: { label: "Category" },
    priority: { label: "Priority", show: (v) => PRIORITY_LABELS[v as keyof typeof PRIORITY_LABELS] ?? String(v) },
    estimated_value: {
      label: "Estimated value",
      show: (v) => formatMoney(Number(v), lookups.currency(tenderId)) ?? String(v),
    },
    currency: { label: "Currency" },
    submission_deadline: { label: "Deadline", show: (v) => formatDateTime(String(v)) },
    owner_id: { label: "Owner", show: (v) => lookups.people.get(String(v)) ?? "a former user" },
  };
}

function taskFields(lookups: Lookups): Record<string, FieldRule> {
  return {
    title: { label: "Title" },
    description: { label: "Description", hideValues: true },
    due_date: { label: "Due date", show: (v) => formatDay(String(v)) },
    priority: { label: "Priority", show: (v) => PRIORITY_LABELS[v as keyof typeof PRIORITY_LABELS] ?? String(v) },
    assignee_id: { label: "Assignee", show: (v) => lookups.people.get(String(v)) ?? "a former user" },
    status: { label: "Status", show: (v) => (v === "done" ? "Done" : "Open") },
  };
}

// "Deadline: 20 Oct 2026, 12:00 → 24 Oct 2026, 12:00"
function changeLines(changes: Record<string, Change>, rules: Record<string, FieldRule>): string[] {
  return Object.entries(changes)
    .filter(([field]) => rules[field])
    .map(([field, c]) => {
      const rule = rules[field];
      if (rule.hideValues) return `${rule.label} changed`;
      const show = (v: unknown) => (v === null || v === undefined || v === "" ? "none" : rule.show ? rule.show(v) : String(v));
      return `${rule.label}: ${show(c.from)} → ${show(c.to)}`;
    });
}

// Fields that are described elsewhere or are pure bookkeeping
const TENDER_SKIP = new Set(["status", "outcome_date", "outcome_reason", "outcome_note", "archived_at", "created_by", "created_at", "id"]);
const TASK_SKIP = new Set(["completed_at", "created_by", "created_at", "id", "tender_id"]);

// ---------------------------------------------------------------------
// Build the feed: newest first
// ---------------------------------------------------------------------
export function buildFeed(activity: ActivityRow[], statusRows: StatusRow[], lookups: Lookups): FeedItem[] {
  const items: FeedItem[] = [];

  // Names that only the log still knows (e.g. a deleted task)
  const loggedName = new Map<string, string>();
  for (const row of [...activity].sort((a, b) => a.id - b.id)) {
    if (!row.entity_id) continue;
    const ch = changesOf(row);
    if (row.action !== "update" && summaryOf(row)) loggedName.set(row.entity_id, summaryOf(row));
    const renamed = (ch.title ?? ch.name)?.to;
    if (row.action === "update" && typeof renamed === "string") loggedName.set(row.entity_id, renamed);
  }
  const taskName = (id: string | null) => (id && (lookups.tasks.get(id) ?? loggedName.get(id))) || "a task";
  const docName = (id: string | null) => (id && (lookups.documents.get(id) ?? loggedName.get(id))) || "a document";

  // Link helpers (only for things that still exist)
  const tabLink = (tenderId: string | null, tab: string, hash = "") => (tenderId ? `/tenders/${tenderId}?tab=${tab}${hash}` : undefined);

  const base = (row: ActivityRow, kind: ActivityKind): Omit<FeedItem, "verb"> => ({
    key: `a${row.id}`,
    at: row.created_at,
    seq: row.id,
    day: dayKey(row.created_at),
    time: timeFmt.format(new Date(row.created_at)),
    kind,
    tenderId: row.tender_id,
    actor: row.actor,
  });

  for (const row of activity) {
    const ch = changesOf(row);
    const id = row.entity_id;

    switch (row.entity_type) {
      // ----- The tender itself -----
      case "tender": {
        if (row.action === "insert") items.push({ ...base(row, "tender"), verb: "created the tender" });
        if (row.action === "delete") {
          const ref = typeof row.details?.reference_no === "string" ? `${row.details.reference_no} · ` : "";
          items.push({ ...base(row, "tender"), verb: "deleted the tender", target: `${ref}${summaryOf(row)}` });
        }
        if (row.action === "update") {
          if ("archived_at" in ch) {
            // No person + archived = the daily retention rule did it (Step 8.2)
            const actor = row.actor ?? (ch.archived_at.to ? RETENTION_RULE : null);
            items.push({ ...base(row, "tender"), actor, key: `a${row.id}-arch`, verb: ch.archived_at.to ? "archived the tender" : "restored the tender" });
          }
          const rules = tenderFields(lookups, row.tender_id);
          const visible = Object.fromEntries(Object.entries(ch).filter(([f]) => !TENDER_SKIP.has(f) && rules[f]));
          const fields = Object.keys(visible);
          if (fields.length === 0) break; // e.g. only the status changed → shown from status history
          items.push({
            ...base(row, "tender"),
            verb: `updated the ${joinNatural(fields.map((f) => rules[f].label.toLowerCase()))}`,
            lines: changeLines(visible, rules),
          });
        }
        break;
      }

      // ----- Tasks -----
      case "task": {
        const href = id && lookups.tasks.has(id) ? tabLink(row.tender_id, "tasks") : undefined;
        if (row.action === "insert") items.push({ ...base(row, "task"), verb: "added the task", target: summaryOf(row), href });
        if (row.action === "delete") items.push({ ...base(row, "task"), verb: "deleted the task", target: summaryOf(row) });
        if (row.action === "update") {
          const fields = Object.keys(ch).filter((f) => !TASK_SKIP.has(f));
          if (fields.length === 0) break;
          const name = taskName(id);
          if (fields.length === 1 && fields[0] === "status") {
            items.push({ ...base(row, "task"), verb: ch.status.to === "done" ? "completed the task" : "reopened the task", target: name, href });
          } else if (fields.length === 1 && fields[0] === "assignee_id") {
            const to = ch.assignee_id.to ? lookups.people.get(String(ch.assignee_id.to)) ?? "a former user" : null;
            items.push(
              to
                ? { ...base(row, "task"), verb: "assigned the task", target: name, suffix: ` to ${to}`, href }
                : { ...base(row, "task"), verb: "unassigned the task", target: name, href }
            );
          } else {
            items.push({ ...base(row, "task"), verb: "updated the task", target: name, href, lines: changeLines(ch, taskFields(lookups)) });
          }
        }
        break;
      }

      // ----- Documents -----
      case "document": {
        const href = id && lookups.documents.has(id) ? tabLink(row.tender_id, "documents") : undefined;
        if (row.action === "insert") items.push({ ...base(row, "document"), verb: "added the document", target: summaryOf(row), href });
        if (row.action === "delete") items.push({ ...base(row, "document"), verb: "deleted the document", target: summaryOf(row) });
        if (row.action === "update") {
          const name = docName(id);
          const category = (v: unknown) => CATEGORY_LABELS[v as DocumentCategory] ?? String(v);
          if ("name" in ch && "category" in ch) {
            items.push({
              ...base(row, "document"), verb: "updated the document", target: name, href,
              lines: [`Name: ${ch.name.from} → ${ch.name.to}`, `Section: ${category(ch.category.from)} → ${category(ch.category.to)}`],
            });
          } else if ("name" in ch) {
            // The name it got THEN (it may have been renamed again since)
            items.push({ ...base(row, "document"), verb: "renamed the document", target: String(ch.name.to), href, lines: [`Was: ${ch.name.from}`] });
          } else if ("category" in ch) {
            items.push({ ...base(row, "document"), verb: "moved the document", target: name, suffix: ` to ${category(ch.category.to)}`, href });
          }
        }
        break;
      }

      // ----- Document versions -----
      case "document_version": {
        // Deleted versions only disappear together with their document,
        // which has its own "deleted the document" line
        if (row.action !== "insert" || !id) break;
        const v = lookups.versions.get(id);
        // v1 is the upload of a new document ("added the document").
        // Unknown = its document was deleted since.
        if (!v || v.version_no === 1) break;
        const href = tabLink(row.tender_id, "documents");
        const restored = v.change_note?.match(/^Restored from v(\d+)$/);
        items.push(
          restored
            ? { ...base(row, "document"), verb: `restored version ${restored[1]} of`, target: docName(v.document_id), suffix: ` as v${v.version_no}`, href }
            : { ...base(row, "document"), verb: `uploaded version ${v.version_no} of`, target: docName(v.document_id), quote: shorten(v.change_note), href }
        );
        break;
      }

      // ----- Comments -----
      case "comment": {
        // A deleted comment's text is never shown again in the feed —
        // its earlier lines just say "(since deleted)"
        const exists = !!id && lookups.comments.has(id);
        const href = exists ? tabLink(row.tender_id, "comments", `#comment-${id}`) : undefined;
        const gone = exists ? {} : { suffix: " (since deleted)" };
        if (row.action === "insert") {
          items.push({ ...base(row, "comment"), verb: "commented", quote: exists ? shorten(summaryOf(row)) : undefined, href, ...gone });
        }
        if (row.action === "update" && "body" in ch) {
          items.push({ ...base(row, "comment"), verb: "edited a comment", quote: exists ? shorten(ch.body.to) : undefined, href, ...gone });
        }
        if (row.action === "delete") items.push({ ...base(row, "comment"), verb: "deleted a comment" });
        break;
      }
    }
  }

  // ----- Status changes (with the note people typed) -----
  for (const s of statusRows) {
    if (!s.from_status) continue; // creation → "created the tender"
    const tenderId = s.tender_id ?? null;

    // Won / Lost: the decision date and reason sit on the matching
    // tender update in the activity log (same moment, same new status)
    const outcome = activity.find(
      (a) =>
        a.entity_type === "tender" &&
        a.action === "update" &&
        changesOf(a).status?.to === s.to_status &&
        Math.abs(new Date(a.created_at).getTime() - new Date(s.changed_at).getTime()) < 10_000
    );
    const oc = outcome ? changesOf(outcome) : {};
    const lines = [`From ${STATUS_LABELS[s.from_status] ?? s.from_status}`];
    if (oc.outcome_date?.to) lines.push(`Decided on ${formatDay(String(oc.outcome_date.to))}`);
    if (oc.outcome_reason?.to) lines.push(`Reason: ${lostReasonLabel(String(oc.outcome_reason.to)) ?? oc.outcome_reason.to}`);

    items.push({
      key: `s${s.id}`,
      at: s.changed_at,
      seq: s.id,
      day: dayKey(s.changed_at),
      time: timeFmt.format(new Date(s.changed_at)),
      kind: "status",
      tenderId,
      actor: s.changed_by,
      verb: "changed the status to",
      target: STATUS_LABELS[s.to_status] ?? s.to_status,
      status: s.to_status,
      lines,
      quote: shorten(s.note),
    });
  }

  // Newest first. Several rows written at the same moment (one save can
  // change many things) keep the order the database wrote them in.
  // (Times compared as numbers: "+00:00" and "Z" style sort the same.)
  const ms = (iso: string) => new Date(iso).getTime();
  const isStatus = (i: FeedItem) => (i.kind === "status" ? 1 : 0);
  return items.sort((a, b) => ms(b.at) - ms(a.at) || isStatus(b) - isStatus(a) || b.seq - a.seq);
}

// Display name for the person who did it
export function actorName(item: FeedItem): string {
  return personName(item.actor) ?? "Someone";
}
