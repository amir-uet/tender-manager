// =====================================================================
//  components/tasks/due-label.tsx
//  Small "when is it due" label for a task, used on the tender's Tasks
//  tab and on the My tasks page.
//    overdue / due today → red
//    due tomorrow        → amber
//    later               → "Due 30 Oct 2026" (plain)
//    done                → "Done 18 Oct 2026"
// =====================================================================

import { cn } from "cn";
import { formatDate, formatDay } from "@/lib/dates";

type Props = {
  dueDate: string | null;       // "YYYY-MM-DD"
  status: "open" | "done";
  completedAt: string | null;
  today: string;                // "YYYY-MM-DD" in the company time zone
};

const RED = "rounded bg-red-50 px-1.5 py-0.5 font-medium text-red-700 ring-1 ring-red-200";
const AMBER = "rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800 ring-1 ring-amber-200";

// Whole days between two "YYYY-MM-DD" values
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);
}

export function DueLabel({ dueDate, status, completedAt, today }: Props) {
  if (status === "done") {
    return <span>{completedAt ? `Done ${formatDate(completedAt)}` : "Done"}</span>;
  }
  if (!dueDate) return <span>No due date</span>;

  const days = daysBetween(today, dueDate);
  let label = `Due ${formatDay(dueDate)}`;
  let tone = "";
  if (days < 0) {
    label = `${-days} ${-days === 1 ? "day" : "days"} overdue`;
    tone = RED;
  } else if (days === 0) {
    label = "Due today";
    tone = RED;
  } else if (days === 1) {
    label = "Due tomorrow";
    tone = AMBER;
  }
  return <span className={cn("tabular-nums", tone)}>{label}</span>;
}
