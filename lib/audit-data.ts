// =====================================================================
//  lib/audit-data.ts                       *** SERVER ONLY ***  Step 8.3
//  Loads audit log entries for the Audit log page and its Excel
//  download (same filters → same entries).
//
//    category  sign-ins / users / data / retention (or all)
//    person    entries BY or ABOUT one person (actor or subject)
//    before    paging: entries older than this id
//
//  Reads with the admin's own session: Row Level Security only lets
//  admins read audit_events.
// =====================================================================

import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { actionsOf, type AuditCategory } from "@/lib/audit-labels";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Person = { full_name: string | null; email: string } | null;

export type AuditRow = {
  id: number;
  at: string;
  action: string;
  actorId: string | null;
  subjectUserId: string | null;
  details: Record<string, unknown> | null;
  actor: string | null;   // current name (anonymised → "Former user")
  subject: string | null;
};

export type AuditFilters = { category: AuditCategory | null; person: string | null; before: number | null };

export async function loadAuditEvents(
  supabase: Supabase,
  filters: AuditFilters,
  limit: number
): Promise<{ rows: AuditRow[]; hasMore: boolean; error: string | null }> {
  // Two links to profiles (who did it / who it was about), so each is named
  let query = supabase
    .from("audit_events")
    .select(
      `id, at, action, actor_id, subject_user_id, details,
       actor:profiles!audit_events_actor_id_fkey(full_name, email),
       subject:profiles!audit_events_subject_user_id_fkey(full_name, email)`
    )
    .order("id", { ascending: false })
    .limit(limit + 1); // one extra tells us whether there are older ones

  if (filters.category) query = query.in("action", [...actionsOf(filters.category)]);
  if (filters.person) query = query.or(`actor_id.eq.${filters.person},subject_user_id.eq.${filters.person}`);
  if (filters.before) query = query.lt("id", filters.before);

  const { data, error } = await query;
  if (error) return { rows: [], hasMore: false, error: error.message };

  const name = (p: Person) => (p ? p.full_name || p.email : null);
  type Raw = {
    id: number; at: string; action: string; actor_id: string | null; subject_user_id: string | null;
    details: Record<string, unknown> | null; actor: Person; subject: Person;
  };
  const rows = ((data ?? []) as unknown as Raw[]).map((r) => ({
    id: r.id,
    at: r.at,
    action: r.action,
    actorId: r.actor_id,
    subjectUserId: r.subject_user_id,
    details: r.details,
    actor: name(r.actor),
    subject: name(r.subject),
  }));

  return { rows: rows.slice(0, limit), hasMore: rows.length > limit, error: null };
}

// URL parameters → filters (anything unexpected is ignored)
export function parseAuditFilters(
  params: Record<string, string | string[] | undefined>,
  isCategory: (v: unknown) => v is AuditCategory
): AuditFilters {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const category = one(params.category);
  const person = one(params.person);
  const before = Number(one(params.before));
  return {
    category: isCategory(category) ? category : null,
    // a uuid only — it goes into a database filter
    person: person && /^[0-9a-f-]{36}$/i.test(person) ? person : null,
    before: Number.isInteger(before) && before > 0 ? before : null,
  };
}
