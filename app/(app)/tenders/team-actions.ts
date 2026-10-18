// =====================================================================
//  app/(app)/tenders/team-actions.ts
//  Add or remove colleagues on a tender's team.
//
//  Why a team? Members (the "member" role) can only edit tenders they
//  own OR are on the team of. Adding someone here lets them work on the
//  tender: edit details, change status, and later add tasks/documents.
//
//  Who may change the team: the tender's owner, managers and admins.
//  (The database allows anyone who can edit the tender; we keep it
//  tighter here so access doesn't spread person to person.)
// =====================================================================
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type TeamResult = { ok: true; message: string } | { ok: false; error: string };

const Ids = z.object({ tenderId: z.uuid(), userId: z.uuid() });

// Shared checks: valid ids, tender exists, caller may manage its team
async function checkAccess(tenderId: string, userId: string) {
  const me = await requireRole(["admin", "manager", "member"]);
  if (!Ids.safeParse({ tenderId, userId }).success) {
    return { error: "That request isn't valid." } as const;
  }

  const supabase = await createClient();
  const { data: tender } = await supabase
    .from("tenders")
    .select("id, owner_id")
    .eq("id", tenderId)
    .is("archived_at", null)
    .maybeSingle();

  if (!tender) return { error: "That tender doesn't exist." } as const;

  const canManage = me.role === "admin" || me.role === "manager" || tender.owner_id === me.id;
  if (!canManage) {
    return { error: "Only the tender owner or a manager can change the team." } as const;
  }
  return { me, supabase, tender } as const;
}

// ---------------------------------------------------------------------
// Add a person to the team
// ---------------------------------------------------------------------
export async function addTeamMember(tenderId: string, userId: string): Promise<TeamResult> {
  const access = await checkAccess(tenderId, userId);
  if ("error" in access) return { ok: false, error: access.error! };
  const { me, supabase, tender } = access;

  if (tender.owner_id === userId) {
    return { ok: false, error: "The owner is already responsible for this tender." };
  }

  // Only active people who can actually work on tenders (not viewers)
  const { data: person } = await supabase
    .from("profiles")
    .select("full_name, email, role, is_active")
    .eq("id", userId)
    .maybeSingle();
  if (!person || !person.is_active || person.role === "viewer") {
    return { ok: false, error: "That person can't be added. Viewers and deactivated users can't work on tenders." };
  }

  const { error } = await supabase
    .from("tender_members")
    .insert({ tender_id: tenderId, user_id: userId, added_by: me.id, role_on_tender: "contributor" });

  const name = person.full_name || person.email;
  if (error) {
    if (error.code === "23505") return { ok: false, error: `${name} is already on the team.` };
    console.error("addTeamMember failed:", error.code, error.message);
    return { ok: false, error: "The team wasn't updated. Try again." };
  }

  revalidatePath(`/tenders/${tenderId}`);
  return { ok: true, message: `${name} added to the team.` };
}

// ---------------------------------------------------------------------
// Remove a person from the team
// ---------------------------------------------------------------------
export async function removeTeamMember(tenderId: string, userId: string): Promise<TeamResult> {
  const access = await checkAccess(tenderId, userId);
  if ("error" in access) return { ok: false, error: access.error! };
  const { supabase } = access;

  const { data, error } = await supabase
    .from("tender_members")
    .delete()
    .eq("tender_id", tenderId)
    .eq("user_id", userId)
    .select("user_id"); // returns the deleted rows

  if (error) {
    console.error("removeTeamMember failed:", error.code, error.message);
    return { ok: false, error: "The team wasn't updated. Try again." };
  }
  if (!data || data.length === 0) {
    return { ok: false, error: "That person isn't on the team any more." };
  }

  revalidatePath(`/tenders/${tenderId}`);
  return { ok: true, message: "Removed from the team." };
}
