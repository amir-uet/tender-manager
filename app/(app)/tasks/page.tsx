// =====================================================================
//  app/(app)/tasks/page.tsx          URL: /tasks?scope=mine|all
//  My tasks: every open task across all tenders, grouped by when it's
//  due, so each person sees what to do first.
//
//    scope=mine (default)  tasks assigned to me
//    scope=all             every open task (who is doing what)
//
//  Tasks on archived tenders are left out.
// =====================================================================

import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "cn";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { MyTaskList, type MyTask, type TaskGroup } from "@/components/tasks/my-task-list";
import { daysBetween } from "@/components/tasks/due-label";
import { todayIso } from "@/lib/dates";

export const metadata: Metadata = { title: "My tasks" };

type Props = { searchParams: Promise<{ scope?: string }> };

// Columns + the tender each task belongs to. tasks links to profiles
// twice (assignee, creator), so the assignee link is named.
const SELECT = `id, title, due_date, priority, status, completed_at, assignee_id,
  assignee:profiles!tasks_assignee_id_fkey(id, full_name, email),
  tender:tenders!tasks_tender_id_fkey(id, reference_no, title, archived_at)`;

export default async function MyTasksPage({ searchParams }: Props) {
  const me = await requireProfile();
  const scope = (await searchParams).scope === "all" ? "all" : "mine";
  const today = todayIso();
  const supabase = await createClient();

  // Completed in the last 14 days (shown folded at the bottom)
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();

  let openQuery = supabase.from("tasks").select(SELECT).eq("status", "open");
  let doneQuery = supabase.from("tasks").select(SELECT).eq("status", "done").gte("completed_at", since);
  if (scope === "mine") {
    openQuery = openQuery.eq("assignee_id", me.id);
    doneQuery = doneQuery.eq("assignee_id", me.id);
  }

  const [{ data: openRows, error }, { data: doneRows }] = await Promise.all([
    openQuery.order("due_date", { ascending: true, nullsFirst: false }).order("created_at").limit(500),
    doneQuery.order("completed_at", { ascending: false }).limit(100),
  ]);

  // Drop tasks whose tender was archived
  type Row = MyTask & { tender: (MyTask["tender"] & { archived_at: string | null }) | null };
  const live = (rows: unknown) => ((rows ?? []) as Row[]).filter((t) => t.tender && !t.tender.archived_at);
  const open = live(openRows);
  const done = live(doneRows);

  // ---- Group open tasks by due date ----
  const groups: TaskGroup[] = [
    { key: "overdue", title: "Overdue", tasks: [], urgent: true },
    { key: "today", title: "Today", tasks: [] },
    { key: "week", title: "Next 7 days", tasks: [] },
    { key: "later", title: "Later", tasks: [] },
    { key: "none", title: "No due date", tasks: [] },
  ];
  const byKey = Object.fromEntries(groups.map((g) => [g.key, g]));
  for (const t of open) {
    if (!t.due_date) byKey.none.tasks.push(t);
    else {
      const days = daysBetween(today, t.due_date);
      if (days < 0) byKey.overdue.tasks.push(t);
      else if (days === 0) byKey.today.tasks.push(t);
      else if (days <= 7) byKey.week.tasks.push(t);
      else byKey.later.tasks.push(t);
    }
  }

  const overdue = byKey.overdue.tasks.length;
  const description =
    open.length === 0
      ? scope === "mine" ? "Nothing open. Well done." : "No open tasks on any tender."
      : `${open.length} open${overdue > 0 ? `, ${overdue} overdue` : ""}`;

  return (
    <>
      <PageHeader title="My tasks" description={description} />

      {/* Mine / Everyone switch (plain links, so it can be bookmarked) */}
      <nav aria-label="Whose tasks" className="mb-6">
        <ul className="flex w-max gap-1 rounded-lg bg-muted p-1">
          {[
            { key: "mine", label: "Assigned to me", href: "/tasks" },
            { key: "all", label: "Everyone", href: "/tasks?scope=all" },
          ].map((tab) => (
            <li key={tab.key}>
              <Link
                href={tab.href}
                aria-current={scope === tab.key ? "page" : undefined}
                className={cn(
                  "block rounded-md px-3 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  scope === tab.key ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {tab.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          Tasks couldn&apos;t be loaded. Refresh the page to try again.
        </p>
      ) : open.length === 0 && done.length === 0 ? (
        <div className="max-w-3xl rounded-lg border border-dashed bg-background px-6 py-12 text-center">
          <p className="font-medium">{scope === "mine" ? "No tasks assigned to you" : "No tasks yet"}</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            Tasks are added on each tender&apos;s Tasks tab. When someone assigns one to you, it appears here.
          </p>
          <Link href="/tenders" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">
            Go to tenders
          </Link>
        </div>
      ) : (
        <MyTaskList
          groups={groups}
          recentlyDone={done}
          showAssignee={scope === "all"}
          canTickAll={me.role === "admin" || me.role === "manager"}
          meId={me.id}
          isViewer={me.role === "viewer"}
          today={today}
        />
      )}
    </>
  );
}
