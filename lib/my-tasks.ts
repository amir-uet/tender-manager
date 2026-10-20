// =====================================================================
//  lib/my-tasks.ts                         *** SERVER ONLY ***  Step 7.5
//  ONE place that loads and groups the tasks for:
//    the My tasks page        app/(app)/tasks/page.tsx
//    its Excel export         app/api/export/tasks/route.ts
//  so the page and the file always show the same tasks, in the same
//  groups and order.
//
//    scope "mine"  tasks assigned to me
//    scope "all"   everyone's tasks
//
//  Open tasks: all of them. Done tasks: completed in the last 14 days.
//  Tasks on archived tenders are left out. Reads with the signed-in
//  person's permissions (RLS).
// =====================================================================

import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { Priority } from "@/lib/tender-input";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type TaskScope = "mine" | "all";
export const isTaskScope = (value: unknown): value is TaskScope => value === "mine" || value === "all";

// How far back "recently completed" goes (page and export)
export const DONE_DAYS = 14;

// Columns + the tender each task belongs to. tasks links to profiles
// twice (assignee, creator), so the assignee link is named.
const SELECT = `id, title, description, due_date, priority, status, completed_at, assignee_id,
  assignee:profiles!tasks_assignee_id_fkey(id, full_name, email),
  tender:tenders!tasks_tender_id_fkey(id, reference_no, title, archived_at)`;

export type MyTaskRow = {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null; // "YYYY-MM-DD"
  priority: Priority;
  status: "open" | "done";
  completed_at: string | null;
  assignee_id: string | null;
  assignee: { id: string; full_name: string; email: string } | null;
  tender: { id: string; reference_no: string; title: string } | null;
};

// ---------------------------------------------------------------------
// Groups for open tasks, in the order they're shown
// ---------------------------------------------------------------------
export type GroupKey = "overdue" | "today" | "week" | "later" | "none";
export const TASK_GROUPS: { key: GroupKey; title: string; urgent?: boolean }[] = [
  { key: "overdue", title: "Overdue", urgent: true },
  { key: "today", title: "Today" },
  { key: "week", title: "Next 7 days" },
  { key: "later", title: "Later" },
  { key: "none", title: "No due date" },
];

// Which group an open task belongs to (dates in the company time zone)
export function taskGroupKey(dueDate: string | null, today: string): GroupKey {
  if (!dueDate) return "none";
  // Whole days from today to the due date ("YYYY-MM-DD" values)
  const days = Math.round((Date.parse(`${dueDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  if (days <= 7) return "week";
  return "later";
}

// ---------------------------------------------------------------------
// Load
// ---------------------------------------------------------------------
export async function loadMyTasks(
  supabase: Supabase,
  opts: { scope: TaskScope; meId: string; now?: Date; openLimit?: number; doneLimit?: number }
): Promise<{ open: MyTaskRow[]; done: MyTaskRow[]; error: string | null }> {
  const now = opts.now ?? new Date();
  const since = new Date(now.getTime() - DONE_DAYS * 86_400_000).toISOString();

  let openQuery = supabase.from("tasks").select(SELECT).eq("status", "open");
  let doneQuery = supabase.from("tasks").select(SELECT).eq("status", "done").gte("completed_at", since);
  if (opts.scope === "mine") {
    openQuery = openQuery.eq("assignee_id", opts.meId);
    doneQuery = doneQuery.eq("assignee_id", opts.meId);
  }

  const [{ data: openRows, error }, { data: doneRows }] = await Promise.all([
    // Soonest due first, no due date last
    openQuery.order("due_date", { ascending: true, nullsFirst: false }).order("created_at").limit(opts.openLimit ?? 500),
    // Most recently completed first
    doneQuery.order("completed_at", { ascending: false }).limit(opts.doneLimit ?? 100),
  ]);

  // Drop tasks whose tender was archived
  type Row = MyTaskRow & { tender: (MyTaskRow["tender"] & { archived_at: string | null }) | null };
  const live = (rows: unknown) => ((rows ?? []) as Row[]).filter((t) => t.tender && !t.tender.archived_at);

  return { open: live(openRows), done: live(doneRows), error: error?.message ?? null };
}
