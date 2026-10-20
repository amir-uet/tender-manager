// =====================================================================
//  app/api/export/tasks/route.ts                              Step 7.5
//    /api/export/tasks             → tasks-mine-2026-10-21.xlsx
//    /api/export/tasks?scope=all   → tasks-everyone-2026-10-21.xlsx
//
//  The My tasks page as an Excel file: the SAME tasks, groups and order
//  (shared loader: lib/my-tasks.ts).
//
//  Sheet 1 "Tasks": open tasks first (Overdue, Today, Next 7 days,
//                   Later, No due date), then those completed in the
//                   last 14 days. Header frozen, filter arrows.
//  Sheet 2 "About": who exported it, when, which list, the counts.
//
//  Reads with the signed-in person's permissions (RLS).
//  Step 8.3: each download is recorded in the audit log.
// =====================================================================

import { NextResponse, type NextRequest } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { APP_TIMEZONE } from "@/lib/config";
import { todayIso } from "@/lib/dates";
import { PRIORITY_LABELS } from "@/lib/tender-input";
import { DONE_DAYS, loadMyTasks, TASK_GROUPS, taskGroupKey, type MyTaskRow } from "@/lib/my-tasks";
import { audit } from "@/lib/audit";
import {
  aboutSheet, buildWorkbook, companyNowText, companyToday, dateOnly, dateTime, header, longText, text, xlsxResponse, type Cell,
} from "@/lib/excel";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const me = await getCurrentProfile();
  if (!me || !me.is_active) return NextResponse.redirect(new URL("/login", request.url));

  const scope = request.nextUrl.searchParams.get("scope") === "all" ? "all" : "mine";
  const now = new Date();
  const today = todayIso(now);

  const supabase = await createClient();
  // Higher limits than the page: a file has room for everything
  const { open, done, error } = await loadMyTasks(supabase, { scope, meId: me.id, now, openLimit: 5000, doneLimit: 5000 });
  if (error) {
    console.error("task export failed:", error);
    return new NextResponse("The export failed. Go back and try again.", { status: 500 });
  }

  // Open tasks in group order (Overdue first), keeping the due-date
  // order inside each group — exactly like the page
  const groupTitle = Object.fromEntries(TASK_GROUPS.map((g) => [g.key, g.title]));
  const order = TASK_GROUPS.map((g) => g.key);
  const openSorted = open
    .map((t) => ({ t, group: taskGroupKey(t.due_date, today) }))
    .sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group)); // stable: keeps due-date order
  const overdueCount = openSorted.filter((x) => x.group === "overdue").length;

  // ---- Sheet 1: the tasks ----
  const row = (t: MyTaskRow, when: string): Cell[] => [
    text(when),
    text(t.title),
    text(t.tender?.reference_no),
    text(t.tender?.title),
    text(t.assignee ? t.assignee.full_name || t.assignee.email : "Unassigned"),
    dateOnly(t.due_date),
    text(PRIORITY_LABELS[t.priority] ?? t.priority),
    text(t.status === "done" ? "Done" : "Open"),
    dateTime(t.completed_at),
    longText(t.description),
  ];
  const rows: Cell[][] = [
    ["When", "Task", "Tender", "Tender title", "Assigned to", "Due", "Priority", "Status", "Completed", "Details"].map(header),
    ...openSorted.map(({ t, group }) => row(t, groupTitle[group])),
    ...done.map((t) => row(t, "Done")),
  ];

  const scopeLabel = scope === "all" ? "Everyone's tasks" : `Tasks assigned to ${me.full_name || me.email}`;
  const bytes = await buildWorkbook([
    {
      name: "Tasks",
      landscape: true,
      rows,
      widths: [13, 40, 14, 34, 20, 13, 10, 9, 18, 50],
    },
    aboutSheet("Tender Manager — task list", [
      ["Exported by", `${me.full_name || me.email} (${me.email})`],
      ["Exported at", `${companyNowText(now)} (${APP_TIMEZONE})`],
      ["List", scopeLabel],
      ["Open tasks", `${open.length}${overdueCount ? ` (${overdueCount} overdue)` : ""}`],
      ["Completed", `${done.length} in the last ${DONE_DAYS} days`],
      ["Notes", `Same tasks as the My tasks page. Dates are in the company time zone (${APP_TIMEZONE}). Tasks on archived tenders are not included.`],
    ]),
  ]);

  // Audit log (Step 8.3): who downloaded what
  await audit("export_downloaded", { actorId: me.id, details: { what: "task_list_excel", scope, rows: open.length + done.length } });
  return xlsxResponse(bytes, `tasks-${scope === "all" ? "everyone" : "mine"}-${companyToday(now)}.xlsx`);
}
