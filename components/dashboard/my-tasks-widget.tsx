// =====================================================================
//  components/dashboard/my-tasks-widget.tsx                  Step 6.1
//  "My open tasks": the signed-in person's next few tasks, soonest
//  first, with the same due labels as the My tasks page.
// =====================================================================

import Link from "next/link";
import { DueLabel } from "@/components/tasks/due-label";
import type { MyTask } from "@/lib/dashboard-data";

export function MyTasksWidget({ tasks, today }: { tasks: MyTask[]; today: string }) {
  if (tasks.length === 0) {
    return <p className="px-5 py-8 text-center text-sm text-muted-foreground">Nothing assigned to you right now.</p>;
  }

  return (
    <ul className="divide-y">
      {tasks.map((t) => (
        <li key={t.id} className="px-5 py-3">
          <Link
            href={t.tender ? `/tenders/${t.tender.id}?tab=tasks` : "/tasks"}
            className="block text-sm font-medium hover:underline"
          >
            {t.title}
          </Link>
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="min-w-0 truncate tabular-nums">{t.tender?.reference_no}</span>
            <DueLabel dueDate={t.due_date} status="open" completedAt={null} today={today} />
          </div>
        </li>
      ))}
    </ul>
  );
}
