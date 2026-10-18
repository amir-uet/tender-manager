// =====================================================================
//  app/(app)/tenders/actions.ts
//  Server Actions for tenders.
//    - createTender   (Step 2.2)
//  Step 2.3 adds updateTender here.
//
//  Who may create: admin, manager, member (not viewer).
//  Members always own the tenders they create; admins and managers may
//  pick any active team member as owner. The database RLS policy
//  "tenders: editors create" enforces the same rule.
// =====================================================================
"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { zonedInputToUtcIso } from "@/lib/dates";
import {
  TenderInputSchema,
  toFieldErrors,
  type TenderActionResult,
  type TenderInput,
} from "@/lib/tender-input";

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
    .insert({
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
      owner_id: ownerId,
      created_by: me.id, // required by RLS
    })
    .select("id")
    .single();

  if (error) {
    // 23505 = unique violation → the reference number is taken
    if (error.code === "23505") {
      return {
        ok: false,
        error: "Check the highlighted fields.",
        fieldErrors: { referenceNo: `${v.referenceNo} is already used by another tender.` },
      };
    }
    console.error("createTender failed:", error.code, error.message);
    return { ok: false, error: "The tender wasn't saved. Try again." };
  }

  revalidatePath("/tenders");
  return { ok: true, id: data.id, message: `${v.referenceNo} created.` };
}
