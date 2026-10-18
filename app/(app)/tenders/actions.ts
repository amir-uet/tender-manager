// =====================================================================
//  app/(app)/tenders/actions.ts
//  Server Actions for tenders.
//    - createTender         (Step 2.2)
//    - updateTender         (Step 2.3)
//    - changeTenderStatus   (Step 2.4, new)
//
//  Who may create: admin, manager, member (not viewer).
//  Who may edit:   admins and managers → any tender;
//                  members → tenders they own or are on the team of.
//  The database RLS policies enforce the same rules; these checks just
//  give friendlier messages.
//
//  Owners: members always own what they create and can't reassign a
//  tender to someone else; admins and managers can pick any owner.
// =====================================================================
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { zonedInputToUtcIso } from "@/lib/dates";
import {
  TenderInputSchema,
  toFieldErrors,
  type TenderActionResult,
  type TenderInput,
} from "@/lib/tender-input";
import { LOST_REASONS, OUTCOME_STATUSES, STATUS_ORDER, type TenderStatus } from "@/lib/tenders";

// Shared: the tender columns that come straight from the form
function formToColumns(v: z.output<typeof TenderInputSchema>) {
  return {
    reference_no: v.referenceNo,
    title: v.title,
    client_name: v.clientName,
    category: v.category,
    description: v.description,
    priority: v.priority,
    estimated_value: v.estimatedValue,
    currency: v.currency,
    // Form gives company-local date + time → store the exact UTC moment
    submission_deadline: zonedInputToUtcIso(v.deadlineDate, v.deadlineTime),
  };
}

// Shared: "reference already used" → message under the Reference field
function duplicateReference(referenceNo: string): TenderActionResult {
  return {
    ok: false,
    error: "Check the highlighted fields.",
    fieldErrors: { referenceNo: `${referenceNo} is already used by another tender.` },
  };
}

// ---------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------
export async function createTender(input: TenderInput): Promise<TenderActionResult> {
  const me = await requireRole(["admin", "manager", "member"]);

  const parsed = TenderInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fieldErrors: toFieldErrors(parsed.error) };
  }
  const v = parsed.data;

  // Members can only create tenders they own themselves
  const ownerId = me.role === "member" ? me.id : v.ownerId ?? me.id;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tenders")
    .insert({ ...formToColumns(v), owner_id: ownerId, created_by: me.id })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") return duplicateReference(v.referenceNo); // unique violation
    console.error("createTender failed:", error.code, error.message);
    return { ok: false, error: "The tender wasn't saved. Try again." };
  }

  revalidatePath("/tenders");
  return { ok: true, id: data.id, message: `${v.referenceNo} created.` };
}

// ---------------------------------------------------------------------
// Update (everything on the form; status changes come in Step 2.4)
// ---------------------------------------------------------------------
export async function updateTender(id: string, input: TenderInput): Promise<TenderActionResult> {
  const me = await requireRole(["admin", "manager", "member"]);

  if (!z.uuid().safeParse(id).success) {
    return { ok: false, error: "That tender doesn't exist." };
  }

  const parsed = TenderInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fieldErrors: toFieldErrors(parsed.error) };
  }
  const v = parsed.data;

  // Members keep the existing owner (they can't hand a tender to someone else)
  const columns =
    me.role === "member" ? formToColumns(v) : { ...formToColumns(v), owner_id: v.ownerId };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tenders")
    .update(columns)
    .eq("id", id)
    .is("archived_at", null)
    .select("id")
    .maybeSingle(); // null when RLS hid the row (no permission) or it's gone

  if (error) {
    if (error.code === "23505") return duplicateReference(v.referenceNo);
    console.error("updateTender failed:", error.code, error.message);
    return { ok: false, error: "Your changes weren't saved. Try again." };
  }
  if (!data) {
    return { ok: false, error: "You can't edit this tender, or it no longer exists." };
  }

  revalidatePath("/tenders");
  revalidatePath(`/tenders/${id}`);
  return { ok: true, id, message: "Changes saved." };
}

// ---------------------------------------------------------------------
// Change status (Step 2.4)
//
// Goes through the database function change_tender_status(), which
// enforces the workflow rules in ONE place:
//   - only people who may edit the tender can change its status
//   - a note is required (it's saved in the status history)
//   - "Submitted" needs at least one document of type "proposal"
//   - "Won" / "Lost" need an outcome date
// The history row is written automatically by a database trigger.
// ---------------------------------------------------------------------
const StatusChangeSchema = z
  .object({
    tenderId: z.uuid(),
    status: z.enum(STATUS_ORDER as [TenderStatus, ...TenderStatus[]]),
    note: z.string().trim().min(3, "Add a short note (at least 3 characters).").max(1000, "Keep the note under 1,000 characters."),
    outcomeDate: z.string().refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Enter a valid date."),
    outcomeReason: z.string().refine((v) => v === "" || v in LOST_REASONS, "Choose a reason from the list."),
  })
  .refine((v) => !OUTCOME_STATUSES.includes(v.status) || v.outcomeDate !== "", {
    message: "Enter the date the result was announced.",
    path: ["outcomeDate"],
  });

export type StatusChangeInput = z.input<typeof StatusChangeSchema>;
export type StatusChangeResult =
  | { ok: true; message: string }
  | { ok: false; error: string };

// Messages raised by the database function that are fine to show as-is
const RULE_MESSAGES = [
  "Upload a proposal document before marking the tender as Submitted",
  "A note is required when changing status",
  "An outcome date is required for Won / Lost",
];

export async function changeTenderStatus(input: StatusChangeInput): Promise<StatusChangeResult> {
  await requireRole(["admin", "manager", "member"]);

  const parsed = StatusChangeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("change_tender_status", {
    p_tender_id: v.tenderId,
    p_new_status: v.status,
    p_note: v.note,
    p_outcome_date: OUTCOME_STATUSES.includes(v.status) ? v.outcomeDate : null,
    p_outcome_reason: v.status === "lost" && v.outcomeReason ? v.outcomeReason : null,
  });

  if (error) {
    if (error.code === "42501") {
      return { ok: false, error: "You can't change the status of this tender." };
    }
    const rule = RULE_MESSAGES.find((m) => error.message?.includes(m));
    if (rule) return { ok: false, error: `${rule}.` };
    console.error("changeTenderStatus failed:", error.code, error.message);
    return { ok: false, error: "The status wasn't changed. Try again." };
  }

  revalidatePath("/tenders");
  revalidatePath(`/tenders/${v.tenderId}`);
  return { ok: true, message: "Status updated." };
}
