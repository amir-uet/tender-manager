// =====================================================================
//  app/(app)/tenders/task-actions.ts
//  Server Actions for tasks on a tender:
//    createTask, updateTask, setTaskDone, deleteTask
//
//  Who may do what (enforced by the database RLS policies too):
//    add / edit / delete  → anyone who can edit the tender
//                           (owner, team members, managers, admins)
//    tick done / reopen   → the same people, PLUS the task's assignee
//                           (assignees can't change other task details)
//  Viewers can't change tasks.
//
//  Automatic, via database triggers:
//    - the assignee gets an in-app notification (shown in Step 3.3)
//    - completed_at is set when a task is ticked off
//    - every change is written to the activity log
// =====================================================================
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type TaskResult = { ok: true; message: string } | { ok: false; error: string };

const TaskSchema = z.object({
  title: z.string().trim().min(2, "Enter what needs doing.").max(200, "Keep the task under 200 characters."),
  description: z
    .string()
    .trim()
    .max(2000, "Keep the details under 2,000 characters.")
    .transform((v) => (v === "" ? null : v)),
  assigneeId: z.uuid().nullable(),
  dueDate: z
    .string()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Enter a valid date.")
    .transform((v) => (v === "" ? null : v)),
  priority: z.enum(["low", "medium", "high"]),
});

export type TaskInput = z.input<typeof TaskSchema>;

// After any change: refresh the tender page and My tasks
function refresh(tenderId: string) {
  revalidatePath(`/tenders/${tenderId}`);
  revalidatePath("/tasks");
}

const NO_ACCESS = "You can't change tasks on this tender.";

// ---------------------------------------------------------------------
// Add a task
// ---------------------------------------------------------------------
export async function createTask(tenderId: string, input: TaskInput): Promise<TaskResult> {
  const me = await requireRole(["admin", "manager", "member"]);
  if (!z.uuid().safeParse(tenderId).success) return { ok: false, error: "That tender doesn't exist." };

  const parsed = TaskSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the task and try again." };
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("tasks").insert({
    tender_id: tenderId,
    title: v.title,
    description: v.description,
    assignee_id: v.assigneeId,
    due_date: v.dueDate,
    priority: v.priority,
    created_by: me.id, // required by RLS
  });

  if (error) {
    if (error.code === "42501") return { ok: false, error: NO_ACCESS }; // RLS refused
    console.error("createTask failed:", error.code, error.message);
    return { ok: false, error: "The task wasn't saved. Try again." };
  }

  refresh(tenderId);
  return { ok: true, message: "Task added." };
}

// ---------------------------------------------------------------------
// Edit a task
// ---------------------------------------------------------------------
export async function updateTask(taskId: string, input: TaskInput): Promise<TaskResult> {
  await requireRole(["admin", "manager", "member"]);
  if (!z.uuid().safeParse(taskId).success) return { ok: false, error: "That task doesn't exist." };

  const parsed = TaskSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the task and try again." };
  const v = parsed.data;

  const supabase = await createClient();

  // Editing details needs edit rights on the TENDER. (The database also
  // lets the assignee update their task, but only so they can tick it
  // off — that's setTaskDone below.)
  const { data: current } = await supabase.from("tasks").select("tender_id").eq("id", taskId).maybeSingle();
  if (!current) return { ok: false, error: "That task doesn't exist." };
  const { data: canEdit } = await supabase.rpc("can_edit_tender", { p_tender_id: current.tender_id });
  if (!canEdit) return { ok: false, error: NO_ACCESS };

  const { data, error } = await supabase
    .from("tasks")
    .update({
      title: v.title,
      description: v.description,
      assignee_id: v.assigneeId,
      due_date: v.dueDate,
      priority: v.priority,
    })
    .eq("id", taskId)
    .select("tender_id")
    .maybeSingle(); // null when RLS hid the row (no permission)

  if (error) {
    console.error("updateTask failed:", error.code, error.message);
    return { ok: false, error: "Your changes weren't saved. Try again." };
  }
  if (!data) return { ok: false, error: NO_ACCESS };

  refresh(data.tender_id);
  return { ok: true, message: "Task updated." };
}

// ---------------------------------------------------------------------
// Tick off / reopen (assignees may do this on their own tasks)
// ---------------------------------------------------------------------
export async function setTaskDone(taskId: string, done: boolean): Promise<TaskResult> {
  await requireRole(["admin", "manager", "member"]);
  if (!z.uuid().safeParse(taskId).success) return { ok: false, error: "That task doesn't exist." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .update({ status: done ? "done" : "open" })
    .eq("id", taskId)
    .select("tender_id")
    .maybeSingle();

  if (error) {
    console.error("setTaskDone failed:", error.code, error.message);
    return { ok: false, error: "The task wasn't updated. Try again." };
  }
  if (!data) return { ok: false, error: NO_ACCESS };

  refresh(data.tender_id);
  return { ok: true, message: done ? "Task completed." : "Task reopened." };
}

// ---------------------------------------------------------------------
// Delete a task (recorded in the activity log)
// ---------------------------------------------------------------------
export async function deleteTask(taskId: string): Promise<TaskResult> {
  await requireRole(["admin", "manager", "member"]);
  if (!z.uuid().safeParse(taskId).success) return { ok: false, error: "That task doesn't exist." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").delete().eq("id", taskId).select("tender_id");

  if (error) {
    console.error("deleteTask failed:", error.code, error.message);
    return { ok: false, error: "The task wasn't deleted. Try again." };
  }
  if (!data || data.length === 0) return { ok: false, error: NO_ACCESS };

  refresh(data[0].tender_id);
  return { ok: true, message: "Task deleted." };
}
