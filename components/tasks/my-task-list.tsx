// =====================================================================
//  components/tasks/my-task-list.tsx
//  The grouped list on the My tasks page:
//    Overdue · Today · Next 7 days · Later · No due date
//  plus "Recently completed" folded away at the bottom.
//
//  Each task links to its tender and can be ticked off here directly
//  (if you're allowed to: your own tasks, or any task for managers).
//
//  STEP 9.1 CHANGE: the tick box has a finger-sized (40 px) tap area.
// =====================================================================
"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "cn";
import { DueLabel } from "@/components/tasks/due-label";
import { setTaskDone } from "@/app/(app)/tenders/task-actions";
import { getInitials } from "@/lib/roles";
import type { Priority } from "@/lib/tender-input";

export type MyTask = {
  id: string;
  title: string;
  due_date: string | null;
  priority: Priority;
  status: "open" | "done";
  completed_at: string | null;
  assignee_id: string | null;
  assignee: { id: string; full_name: string; email: string } | null;
  tender: { id: string; reference_no: string; title: string } | null;
};

export type TaskGroup = { key: string; title: string; tasks: MyTask[]; urgent?: boolean };

type Props = {
  groups: TaskGroup[];          // open tasks, already grouped by the page
  recentlyDone: MyTask[];
  showAssignee: boolean;        // true in the "Everyone" view
  canTickAll: boolean;          // managers/admins may tick any task
  meId: string;
  isViewer: boolean;
  today: string;
};

export function MyTaskList({ groups, recentlyDone, showAssignee, canTickAll, meId, isViewer, today }: Props) {
  const canTick = (t: MyTask) => !isViewer && (canTickAll || t.assignee_id === meId);
  const visible = groups.filter((g) => g.tasks.length > 0);

  return (
    <div className="max-w-3xl space-y-8">
      {visible.map((group) => (
        <section key={group.key} aria-labelledby={`group-${group.key}`}>
          <h2
            id={`group-${group.key}`}
            className={cn("mb-2 flex items-baseline gap-2 text-sm font-semibold", group.urgent && "text-red-700")}
          >
            {group.title}
            <span className="text-xs font-normal tabular-nums text-muted-foreground">{group.tasks.length}</span>
          </h2>
          <ul className="divide-y rounded-lg border bg-background">
            {group.tasks.map((t) => (
              <Row key={t.id} task={t} canTick={canTick(t)} showAssignee={showAssignee} today={today} />
            ))}
          </ul>
        </section>
      ))}

      {recentlyDone.length > 0 && (
        <details>
          <summary className="cursor-pointer select-none text-sm font-medium text-muted-foreground hover:text-foreground">
            Completed in the last 14 days ({recentlyDone.length})
          </summary>
          <ul className="mt-3 divide-y rounded-lg border bg-background">
            {recentlyDone.map((t) => (
              <Row key={t.id} task={t} canTick={canTick(t)} showAssignee={showAssignee} today={today} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

// One task: checkbox, title, tender link, due label (+ assignee)
function Row({ task, canTick, showAssignee, today }: { task: MyTask; canTick: boolean; showAssignee: boolean; today: string }) {
  const router = useRouter();
  const [checked, setChecked] = useState(task.status === "done");
  const [isPending, startTransition] = useTransition();

  function toggle(next: boolean) {
    setChecked(next); // show it straight away
    startTransition(async () => {
      const result = await setTaskDone(task.id, next);
      if (result.ok) {
        toast.success(result.message);
        router.refresh();
      } else {
        setChecked(!next); // undo
        toast.error(result.error);
      }
    });
  }

  const assigneeName = task.assignee ? task.assignee.full_name || task.assignee.email : null;

  return (
    <li className={cn("flex gap-3 px-4 py-3", isPending && "opacity-60")}>
      {/* Step 9.1: the label gives the small box a finger-sized tap area
          (40 px) without moving it: -m-3 cancels the p-3 around it */}
      <label className="-m-3 flex shrink-0 cursor-pointer self-start p-3 has-disabled:cursor-not-allowed">
        <input
          type="checkbox"
          checked={checked}
          disabled={!canTick || isPending}
          onChange={(e) => toggle(e.target.checked)}
          aria-label={checked ? `Reopen "${task.title}"` : `Complete "${task.title}"`}
          className="mt-0.5 size-4 shrink-0 accent-primary disabled:cursor-not-allowed"
        />
      </label>
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-medium", checked && "text-muted-foreground line-through")}>
          {task.title}
          {task.priority === "high" && !checked && (
            <span className="ml-2 align-middle text-xs font-medium text-foreground">High priority</span>
          )}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <DueLabel dueDate={task.due_date} status={checked ? "done" : "open"} completedAt={task.completed_at} today={today} />
          {task.tender && (
            <Link href={`/tenders/${task.tender.id}?tab=tasks`} className="min-w-0 truncate hover:text-foreground hover:underline">
              <span className="tabular-nums">{task.tender.reference_no}</span>
              <span className="ml-2">{task.tender.title}</span>
            </Link>
          )}
          {showAssignee && (
            <span className="flex items-center gap-1.5">
              {assigneeName ? (
                <>
                  <span aria-hidden className="flex size-5 items-center justify-center rounded-full bg-secondary text-[9px] font-semibold text-secondary-foreground">
                    {getInitials(task.assignee!.full_name, task.assignee!.email)}
                  </span>
                  {assigneeName}
                </>
              ) : (
                "Unassigned"
              )}
            </span>
          )}
        </div>
      </div>
    </li>
  );
}
