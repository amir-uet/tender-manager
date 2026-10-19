// =====================================================================
//  components/tasks/task-dialog.tsx
//  One dialog for both "Add task" and "Edit task".
//    - Add:  pass tenderId, no task  → shows an "Add task" button
//    - Edit: pass the task           → opened from the task's ⋯ menu
//                                      (controlled with open/onOpenChange)
// =====================================================================
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createTask, updateTask } from "@/app/(app)/tenders/task-actions";
import { PRIORITY_LABELS, type Priority } from "@/lib/tender-input";
import type { TaskItem } from "@/components/tasks/task-list";

type Props = {
  tenderId: string;
  people: { id: string; name: string }[]; // possible assignees
  task?: TaskItem;                        // present = edit mode
  open?: boolean;                         // edit mode is controlled
  onOpenChange?: (open: boolean) => void;
};

// "none" stands for "Unassigned" (a dropdown value can't be empty)
const UNASSIGNED = "none";

export function TaskDialog({ tenderId, people, task, open: controlledOpen, onOpenChange }: Props) {
  const router = useRouter();
  const isEdit = !!task;

  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = onOpenChange ?? setInnerOpen;

  const [assignee, setAssignee] = useState<string>(task?.assignee_id ?? UNASSIGNED);
  const [priority, setPriority] = useState<Priority>(task?.priority ?? "medium");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const peopleItems: Record<string, string> = {
    [UNASSIGNED]: "Unassigned",
    ...Object.fromEntries(people.map((p) => [p.id, p.name])),
  };

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      // Fresh form each time (edit mode starts from the task's values)
      setAssignee(task?.assignee_id ?? UNASSIGNED);
      setPriority(task?.priority ?? "medium");
      setError(null);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const input = {
      title: String(f.get("title") ?? ""),
      description: String(f.get("description") ?? ""),
      assigneeId: assignee === UNASSIGNED ? null : assignee,
      dueDate: String(f.get("dueDate") ?? ""),
      priority,
    };
    setError(null);

    startTransition(async () => {
      const result = isEdit ? await updateTask(task.id, input) : await createTask(tenderId, input);
      if (result.ok) {
        toast.success(result.message);
        setOpen(false);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {/* Only "Add" has its own button; "Edit" opens from the task menu */}
      {!isEdit && (
        <DialogTrigger render={<Button />}>
          <Plus className="size-4" aria-hidden />
          Add task
        </DialogTrigger>
      )}

      <DialogContent className="sm:max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{isEdit ? "Edit task" : "Add a task"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="task-title">Task</Label>
            <Input id="task-title" name="title" defaultValue={task?.title} placeholder="e.g. Draft the technical proposal" required autoFocus />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label id="task-assignee-label">Assigned to</Label>
              <Select items={peopleItems} value={assignee} onValueChange={(v) => setAssignee(typeof v === "string" ? v : UNASSIGNED)}>
                <SelectTrigger aria-labelledby="task-assignee-label" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(peopleItems).map(([id, name]) => (
                    <SelectItem key={id} value={id}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="task-due">
                Due date <span className="ml-1 font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Input id="task-due" name="dueDate" type="date" defaultValue={task?.due_date ?? ""} />
            </div>
          </div>

          <div className="space-y-2 sm:w-1/2 sm:pr-2">
            <Label id="task-priority-label">Priority</Label>
            <Select items={PRIORITY_LABELS} value={priority} onValueChange={(v) => v && v in PRIORITY_LABELS && setPriority(v as Priority)}>
              <SelectTrigger aria-labelledby="task-priority-label" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(PRIORITY_LABELS) as Priority[]).map((p) => (
                  <SelectItem key={p} value={p}>{PRIORITY_LABELS[p]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="task-desc">
              Details <span className="ml-1 font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Textarea id="task-desc" name="description" rows={3} defaultValue={task?.description ?? ""} />
          </div>

          {error && (
            <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving..." : isEdit ? "Save changes" : "Add task"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
