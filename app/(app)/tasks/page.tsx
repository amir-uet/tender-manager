// =====================================================================
//  app/(app)/tasks/page.tsx          URL: /tasks?scope=mine|all
//  My tasks: every open task across all tenders, grouped by when it's
//  due, so each person sees what to do first.
//
//    scope=mine (default)  tasks assigned to me
//    scope=all             every open task (who is doing what)
//
//  Tasks on archived tenders are left out.
//
//  Step 7.5: loading and grouping moved to lib/my-tasks.ts (shared with
//  the Excel export), and an "Export" button downloads exactly this list.
// =====================================================================

import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { cn } from "cn";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { MyTaskList, type TaskGroup } from "@/components/tasks/my-task-list";
import { todayIso } from "@/lib/dates";
import { loadMyTasks, TASK_GROUPS, taskGroupKey } from "@/lib/my-tasks";

export const metadata: Metadata = { title: "My tasks" };

type Props = { searchParams: Promise<{ scope?: string }> };

export default async function MyTasksPage({ searchParams }: Props) {
  const me = await requireProfile();
  const scope = (await searchParams).scope === "all" ? "all" : "mine";
  const today = todayIso();
  const supabase = await createClient();

  // Open tasks + those completed in the last 14 days (lib/my-tasks.ts)
  const { open, done, error } = await loadMyTasks(supabase, { scope, meId: me.id });

  // ---- Group open tasks by due date ----
  const groups: TaskGroup[] = TASK_GROUPS.map((g) => ({ ...g, tasks: [] }));
  const byKey = Object.fromEntries(groups.map((g) => [g.key, g]));
  for (const t of open) byKey[taskGroupKey(t.due_date, today)].tasks.push(t);

  const overdue = byKey.overdue.tasks.length;
  const description =
    open.length === 0
      ? scope === "mine" ? "Nothing open. Well done." : "No open tasks on any tender."
      : `${open.length} open${overdue > 0 ? `, ${overdue} overdue` : ""}`;

  // Excel file of exactly this list (Step 7.5)
  const exportHref = scope === "all" ? "/api/export/tasks?scope=all" : "/api/export/tasks";

  return (
    <>
      <PageHeader
        title="My tasks"
        description={description}
        actions={
          open.length + done.length > 0 ? (
            // A plain link: the browser saves the file the server sends
            <a
              href={exportHref}
              download
              aria-label="Export these tasks to Excel"
              title="Export these tasks to Excel"
              className={buttonVariants({ variant: "outline" })}
            >
              <Download className="size-4" aria-hidden />
              Export
            </a>
          ) : undefined
        }
      />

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
