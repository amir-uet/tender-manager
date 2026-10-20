// =====================================================================
//  lib/privacy.ts                                             Step 8.5
//  The company details shown on the privacy notice (/privacy).
//
//  ✏️  EDIT THESE before going live for a new client. Anything still in [brackets]
//      shows on the page exactly as written, so a forgotten field is
//      easy to spot.
//
//  The text of the notice itself is in app/privacy/page.tsx. If you
//  change what the notice says, also change `lastUpdated` below.
//
//  The company running the app is the "controller" under the GDPR.
//  Supabase, Vercel and Google are its "processors" (service providers).
// =====================================================================

import type { createAdminClient } from "@/lib/supabase/admin";

export const PRIVACY = {
  /** Legal name of the company that runs this app */
  company: "[Amir & Co.]",

  /** Its postal address (one line) */
  address: "[Islamabad, Pakistan]",

  /** Where people write about their data: an admin or a privacy mailbox */
  contactEmail: "[amir.uet@gmail.com",

  /** Data protection officer, if the company has one. Leave "" if not. */
  dpoContact: "Amir Shahzad, Director of Data Protection, 0092-300-4932063,",

  /** The date this notice last changed (YYYY-MM-DD) */
  lastUpdated: "2026-10-21",
} as const;

// ---------------------------------------------------------------------
// How long notifications (the bell) are kept. The daily job removes
// older ones (app/api/cron/reminders/route.ts). The tender, task or
// comment a notification points to is NOT affected.
// ---------------------------------------------------------------------
export const NOTIFICATIONS_KEEP_MONTHS = 6;

// The daily job: remove notifications older than NOTIFICATIONS_KEEP_MONTHS.
// Uses the secret-key client (the job runs for everyone). Returns how
// many were removed; throws on a database error.
export async function purgeOldNotifications(admin: ReturnType<typeof createAdminClient>): Promise<number> {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - NOTIFICATIONS_KEEP_MONTHS);
  const { count, error } = await admin
    .from("notifications")
    .delete({ count: "exact" })
    .lt("created_at", cutoff.toISOString());
  if (error) throw error;
  return count ?? 0;
}
