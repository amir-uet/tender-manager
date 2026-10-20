// =====================================================================
//  app/(app)/admin/settings/actions.ts                        Step 8.2
//  Server Actions behind Admin → Settings (data retention):
//    - saveRetentionYears  how many years closed tenders are kept
//    - archiveDueNow       run the retention rule now (instead of
//                          waiting for the daily job)
//    - restoreTender       bring an archived tender back
//
//  Protection: requireRole(["admin"]) here, then Row Level Security and
//  the database functions (supabase/migrations/0004_retention.sql)
//  check again. All run with the admin's own session — no secret key.
// =====================================================================
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MAX_RETENTION_YEARS, RETENTION_KEY } from "@/lib/retention";

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

// Everything that lists tenders must refresh after archiving/restoring
function refreshLists() {
  for (const path of ["/admin/settings", "/tenders", "/dashboard", "/search", "/tasks"]) revalidatePath(path);
}

// ---------------------------------------------------------------------
// Years to keep closed tenders (0 = never archive automatically)
// ---------------------------------------------------------------------
const YearsSchema = z.coerce
  .number({ message: "Enter a number of years." })
  .int("Use whole years.")
  .min(0, "Use 0 or more years.")
  .max(MAX_RETENTION_YEARS, `Use at most ${MAX_RETENTION_YEARS} years.`);

export async function saveRetentionYears(input: string): Promise<ActionResult> {
  const me = await requireRole(["admin"]);

  const parsed = YearsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Enter a number of years." };
  }
  const years = parsed.data;

  // upsert: works even if the setting row was ever removed
  const supabase = await createClient();
  const { error } = await supabase.from("app_settings").upsert({
    key: RETENTION_KEY,
    value: years,
    description: "Years to keep Won/Lost/Cancelled tenders before archiving",
    updated_by: me.id,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.error("saveRetentionYears failed:", error.message);
    return { ok: false, error: "The setting wasn't saved. Try again." };
  }

  revalidatePath("/admin/settings");
  return {
    ok: true,
    message:
      years === 0
        ? "Automatic archiving is off."
        : `Closed tenders will be archived ${years} ${years === 1 ? "year" : "years"} after they close.`,
  };
}

// ---------------------------------------------------------------------
// Archive everything that is due now (same rule as the daily job)
// ---------------------------------------------------------------------
export async function archiveDueNow(): Promise<ActionResult> {
  await requireRole(["admin"]);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("archive_due_tenders");
  if (error) {
    console.error("archiveDueNow failed:", error.message);
    if (error.code === "PGRST202") {
      return { ok: false, error: "The database isn't updated yet: run supabase/migrations/0004_retention.sql in Supabase first." };
    }
    return { ok: false, error: "Nothing was archived. Try again." };
  }

  refreshLists();
  const n = Number(data ?? 0);
  return { ok: true, message: n === 0 ? "Nothing was due." : `${n} ${n === 1 ? "tender" : "tenders"} archived.` };
}

// ---------------------------------------------------------------------
// Restore one archived tender. It's also marked "keep"
// (retention_exempt), so the daily job won't archive it again.
// ---------------------------------------------------------------------
export async function restoreTender(tenderId: string): Promise<ActionResult> {
  await requireRole(["admin"]);
  if (!z.uuid().safeParse(tenderId).success) {
    return { ok: false, error: "That request isn't valid." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tenders")
    .update({ archived_at: null, retention_exempt: true })
    .eq("id", tenderId)
    .not("archived_at", "is", null)
    .select("reference_no")
    .maybeSingle();
  if (error) {
    console.error("restoreTender failed:", error.message);
    return { ok: false, error: "The tender wasn't restored. Try again." };
  }
  if (!data) {
    return { ok: false, error: "That tender isn't archived any more." };
  }

  refreshLists();
  return { ok: true, message: `${data.reference_no} is back in the lists, and will be kept.` };
}
