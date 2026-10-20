// =====================================================================
//  lib/audit.ts                            *** SERVER ONLY ***  Step 8.3
//  Write one entry to the audit log (table audit_events, see
//  supabase/migrations/0005_audit_log.sql).
//
//    await audit("sign_in", { actorId: user.id });
//    await audit("export_downloaded", { actorId: me.id,
//      details: { what: "tender_list_excel", file: "tenders-all-….xlsx", rows: 42 } });
//
//  Written with the secret key (only the server can write the log).
//  NEVER throws and never blocks the action it records: if logging
//  fails, the reason goes to the server log and the action carries on.
//  Role / active / anonymised changes are logged by the database itself.
//
//  What NOT to put in details: names, email addresses, IP addresses or
//  other personal data — ids only (data minimisation, GDPR).
// =====================================================================

import "server-only";
import { createAdminClient, hasAdminKey } from "@/lib/supabase/admin";
import type { AuditAction } from "@/lib/audit-labels";

// How long entries are kept (the daily job removes older ones)
export const AUDIT_KEEP_YEARS = 2;

export async function audit(
  action: AuditAction,
  opts: { actorId?: string | null; subjectUserId?: string | null; details?: Record<string, unknown> } = {}
): Promise<void> {
  if (!hasAdminKey()) return; // can't write the log without the secret key
  try {
    const { error } = await createAdminClient()
      .from("audit_events")
      .insert({
        action,
        actor_id: opts.actorId ?? null,
        subject_user_id: opts.subjectUserId ?? null,
        details: opts.details ?? {},
      });
    if (error) console.error(`audit(${action}) failed:`, error.message);
  } catch (e) {
    console.error(`audit(${action}) failed:`, e);
  }
}

// The daily job: remove entries older than AUDIT_KEEP_YEARS
export async function purgeOldAuditEvents(admin: ReturnType<typeof createAdminClient>): Promise<number> {
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - AUDIT_KEEP_YEARS);
  const { count, error } = await admin
    .from("audit_events")
    .delete({ count: "exact" })
    .lt("at", cutoff.toISOString());
  if (error) throw error;
  return count ?? 0;
}

// The account id for an email address, or null (used for failed
// sign-ins and reset requests, so the log says WHICH account was tried
// without storing the typed email address)
export async function profileIdByEmail(email: string): Promise<string | null> {
  if (!hasAdminKey()) return null;
  try {
    const { data } = await createAdminClient()
      .from("profiles")
      .select("id")
      .eq("email", email.trim().toLowerCase())
      .maybeSingle();
    return (data?.id as string | undefined) ?? null;
  } catch {
    return null;
  }
}
