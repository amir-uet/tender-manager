// =====================================================================
//  app/(app)/tenders/saved-filter-actions.ts                 Step 6.5
//  Saved filters for the Tenders list ("My overdue bids", ...).
//
//  Each person's saved filters are private: the database policy
//  "saved filters: own" only lets you read and change your own rows.
//
//  What is stored: the tab, the search words and the filters, as plain
//  text, e.g. {"view":"all","q":"nordic","owner":"me","due":"overdue"}.
//  "owner: me" always means the person using it.
//
//    saveFilter()    new, or update the one with the same name
//    deleteFilter()  returns what was deleted, so "Undo" can re-save it
// =====================================================================
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { normaliseSaved, type SavedParams } from "@/lib/saved-filters";

export type SavedResult = { ok: true; message: string } | { ok: false; error: string };

const MAX_SAVED = 20;

const SaveSchema = z.object({
  name: z.string().trim().min(2, "Give it a name (at least 2 letters).").max(60, "Keep the name under 60 characters."),
  params: z.record(z.string(), z.string()),
});

// ---------------------------------------------------------------------
// Save (or update by name)
// ---------------------------------------------------------------------
export async function saveFilter(input: { name: string; params: SavedParams }): Promise<SavedResult> {
  const me = await requireProfile();
  const parsed = SaveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "That can't be saved." };

  // Keep only valid tab / search / filter values
  const params = normaliseSaved(parsed.data.params);
  if (Object.keys(params).length === 0) return { ok: false, error: "Choose a tab, search or filter to save first." };
  const name = parsed.data.name;

  const supabase = await createClient();
  const { data: mine } = await supabase.from("saved_filters").select("id, name");

  // Same name (ignoring capitals) → update it instead of a duplicate
  const existing = (mine ?? []).find((s) => (s.name as string).toLowerCase() === name.toLowerCase());
  if (existing) {
    const { error } = await supabase.from("saved_filters").update({ name, filters: params }).eq("id", existing.id);
    if (error) {
      console.error("saveFilter update failed:", error.message);
      return { ok: false, error: "It wasn't saved. Try again." };
    }
    revalidatePath("/tenders");
    return { ok: true, message: `“${name}” updated.` };
  }

  if ((mine ?? []).length >= MAX_SAVED) {
    return { ok: false, error: `You can keep up to ${MAX_SAVED} saved filters. Delete one first.` };
  }

  // RLS: user_id must be you
  const { error } = await supabase.from("saved_filters").insert({ user_id: me.id, name, filters: params });
  if (error) {
    console.error("saveFilter insert failed:", error.message);
    return { ok: false, error: "It wasn't saved. Try again." };
  }
  revalidatePath("/tenders");
  return { ok: true, message: `“${name}” saved.` };
}

// ---------------------------------------------------------------------
// Delete — returns the name and params so "Undo" can save them again
// ---------------------------------------------------------------------
export async function deleteFilter(
  id: string
): Promise<{ ok: true; name: string; params: SavedParams } | { ok: false; error: string }> {
  await requireProfile();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "That saved filter doesn't exist." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("saved_filters").delete().eq("id", id).select("name, filters");
  if (error || !data || data.length === 0) return { ok: false, error: "That saved filter was already removed." };

  revalidatePath("/tenders");
  return { ok: true, name: data[0].name as string, params: data[0].filters as SavedParams };
}
