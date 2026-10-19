// =====================================================================
//  components/tasks/task-list.tsx
//  The Tasks tab of a tender.
//    - Open tasks first, nearest due date first
//    - Completed tasks folded away underneath
//    - Tick a box to complete a task (owner/team/managers, or the
//      person it's assigned to)
//    - ⋯ menu → Edit / Delete (people who can edit the tender)
// =====================================================================
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TaskDialog } from "@/components/tasks/task-dialog";
import { deleteTask, setTaskDone } from "@/app/(app)/tenders/task-actions";
import { formatDate, formatDay } from "@/lib/dates";
import { getInitials } from "@/lib/roles";
import type { Priority } from "@/lib/tender-input";

export type TaskItem = {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;     // "YYYY-MM-DD"
  priority: Priority;
  status: "open" | "done";
  completed_at: string | null;
  assignee_id: string | null;
  assignee: { id: string; full_name: string; email: string } | null;
};

type Props = {
  tenderId: string;
  tasks: TaskItem[];
  people: { id: string; name: string }[];
  canEdit: boolean;  // may add / edit / delete tasks on this tender
  meId: string;      // assignees may tick their own tasks
  isViewer: boolean;
  today: string;     // "YYYY-MM-DD" in the company time zone
};

export function TaskList({ tenderId, tasks, people, canEdit, meId, isViewer, today }: Props) {
  const open = tasks.filter((t) => t.status === "open");
  const done = tasks.filter((t) => t.status === "done");

  return (
    <section aria-labelledby="tasks-heading" className="max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="tasks-heading" className="text-base font-semibold">Tasks</h2>
          <p className="text-sm text-muted-foreground">
            {open.length} open{done.length > 0 && `, ${done.length} done`}
          </p>
        </div>
        {canEdit && <TaskDialog tenderId={tenderId} people={people} />}
      </div>

      {tasks.length === 0 ? (
        <div className="rounded-lg border border-dashed bg-background px-6 py-10 text-center">
          <p className="font-medium">No tasks yet</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            {canEdit
              ? "Break the bid into tasks with owners and due dates, so nothing is missed."
              : "Tasks the team adds will appear here."}
          </p>
        </div>
      ) : (
        <>
          {open.length > 0 ? (
            <ul className="divide-y rounded-lg border bg-background">
              {open.map((t) => (
                <TaskRow key={t.id} task={t} tenderId={tenderId} people={people} canEdit={canEdit}
                  canToggle={!isViewer && (canEdit || t.assignee_id === meId)} today={today} />
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border bg-background px-4 py-3 text-sm text-muted-foreground">All tasks are done.</p>
          )}

          {done.length > 0 && (
            // Native <details>: folds open/closed without any JavaScript
            <details className="group mt-6">
              <summary className="cursor-pointer select-none text-sm font-medium text-muted-foreground hover:text-foreground">
                Completed ({done.length})
              </summary>
              <ul className="mt-3 divide-y rounded-lg border bg-background">
                {done.map((t) => (
                  <TaskRow key={t.id} task={t} tenderId={tenderId} people={people} canEdit={canEdit}
                    canToggle={!isViewer && (canEdit || t.assignee_id === meId)} today={today} />
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------
// One task
// ---------------------------------------------------------------------
function TaskRow({
  task, tenderId, people, canEdit, canToggle, today,
}: {
  task: TaskItem; tenderId: string; people: { id: string; name: string }[];
  canEdit: boolean; canToggle: boolean; today: string;
}) {
  const router = useRouter();
  const [checked, setChecked] = useState(task.status === "done");
  const [editOpen, setEditOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Tick / untick: show it immediately, undo if the server says no
  function toggle(next: boolean) {
    setChecked(next);
    startTransition(async () => {
      const result = await setTaskDone(task.id, next);
      if (result.ok) {
        toast.success(result.message);
        router.refresh(); // moves it between Open and Completed
      } else {
        setChecked(!next);
        toast.error(result.error);
      }
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteTask(task.id);
      if (result.ok) {
        toast.success(result.message);
        router.refresh();
      } else {
        toast.error(result.error);
      }
    });
  }

  const assigneeName = task.assignee ? task.assignee.full_name || task.assignee.email : null;

  return (
    <li className={cn("flex gap-3 px-4 py-3", isPending && "opacity-60")}>
      <input
        type="checkbox"
        checked={checked}
        disabled={!canToggle || isPending}
        onChange={(e) => toggle(e.target.checked)}
        aria-label={checked ? `Reopen "${task.title}"` : `Complete "${task.title}"`}
        className="mt-0.5 size-4 shrink-0 accent-primary disabled:cursor-not-allowed"
      />

      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-medium", checked && "text-muted-foreground line-through")}>
          {task.title}
          {task.priority === "high" && !checked && (
            <span className="ml-2 align-middle text-xs font-medium text-foreground no-underline">High priority</span>
          )}
        </p>
        {task.description && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{task.description}</p>}

        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <DueLabel task={task} today={today} />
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
        </div>
      </div>

      {canEdit && (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="ghost" size="icon-sm" aria-label={`Options for "${task.title}"`} />}
            >
              <MoreHorizontal className="size-4" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-36">
              <DropdownMenuItem onClick={() => setEditOpen(true)}>
                <Pencil className="size-4" aria-hidden />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={remove}>
                <Trash2 className="size-4" aria-hidden />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {/* key: if the task changes (e.g. after a refresh), the form starts from the new values */}
          <TaskDialog
            key={`${task.id}-${task.assignee_id}-${task.priority}-${task.due_date}`}
            tenderId={tenderId}
            people={people}
            task={task}
            open={editOpen}
            onOpenChange={setEditOpen}
          />
        </>
      )}
    </li>
  );
}

// "Due today" (red), "Due tomorrow" (amber), "Due 30 Oct 2026", "Done 18 Oct"
function DueLabel({ task, today }: { task: TaskItem; today: string }) {
  if (task.status === "done") {
    return <span>{task.completed_at ? `Done ${formatDate(task.completed_at)}` : "Done"}</span>;
  }
  if (!task.due_date) return <span>No due date</span>;

  const days = Math.round((Date.parse(`${task.due_date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  let label = `Due ${formatDay(task.due_date)}`;
  let tone = "";
  if (days < 0) {
    label = `${-days} ${-days === 1 ? "day" : "days"} overdue`;
    tone = "rounded bg-red-50 px-1.5 py-0.5 font-medium text-red-700 ring-1 ring-red-200";
  } else if (days === 0) {
    label = "Due today";
    tone = "rounded bg-red-50 px-1.5 py-0.5 font-medium text-red-700 ring-1 ring-red-200";
  } else if (days === 1) {
    label = "Due tomorrow";
    tone = "rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800 ring-1 ring-amber-200";
  }
  return <span className={cn("tabular-nums", tone)}>{label}</span>;
}
