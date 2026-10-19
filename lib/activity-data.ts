// =====================================================================
//  lib/activity-data.ts                    *** SERVER ONLY ***  Step 5.2
//  Loads everything the Activity tab of ONE tender needs and turns it
//  into feed items (see lib/activity.ts for the sentences).
//
//  Reads with the signed-in person's permissions (RLS). Everyone who
//  can open the tender can read its activity.
// =====================================================================

import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { buildFeed, dayLabel, type ActivityRow, type FeedItem, type StatusRow } from "@/lib/activity";

type Supabase = Awaited<ReturnType<typeof createClient>>;

// Busy tenders could collect thousands of changes; the tab shows the
// latest ones (plenty for 4–6 tenders a month)
export const TENDER_ACTIVITY_LIMIT = 300;

export type FeedData = {
  items: FeedItem[];
  dayLabels: Record<string, string>; // "2026-10-19" → "Today"
  truncated: boolean;
  limit: number;
};

export async function loadTenderActivity(supabase: Supabase, tenderId: string, currency: string): Promise<FeedData> {
  const [
    { data: activity },
    { data: statusRows },
    { data: tasks },
    { data: documents },
    { data: comments },
    { data: people },
  ] = await Promise.all([
    // The log, newest first. activity_log has two links (tender and
    // actor); we name the actor one to get the person's name.
    supabase
      .from("activity_log")
      .select("id, tender_id, action, entity_type, entity_id, details, created_at, actor:profiles!activity_log_actor_id_fkey(full_name, email)")
      .eq("tender_id", tenderId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(TENDER_ACTIVITY_LIMIT),
    // Status changes with their notes
    supabase
      .from("tender_status_history")
      .select("id, tender_id, from_status, to_status, note, changed_at, changed_by:profiles!tender_status_history_changed_by_fkey(full_name, email)")
      .eq("tender_id", tenderId),
    // Current names, so a renamed task shows its latest name
    supabase.from("tasks").select("id, title").eq("tender_id", tenderId),
    supabase
      .from("documents")
      .select("id, name, versions:document_versions!document_versions_document_id_fkey(id, document_id, version_no, change_note)")
      .eq("tender_id", tenderId),
    // Which comments still exist (deleted ones are not quoted)
    supabase.from("comments").select("id").eq("tender_id", tenderId),
    // Everyone, including deactivated people, for "Owner: A → B"
    supabase.from("profiles").select("id, full_name, email"),
  ]);

  const log = (activity ?? []) as unknown as ActivityRow[];
  const truncated = log.length === TENDER_ACTIVITY_LIMIT;

  // If the log was cut off, cut the status changes at the same point
  const oldestShown = truncated ? new Date(log[log.length - 1].created_at).getTime() : 0;
  const status = ((statusRows ?? []) as unknown as StatusRow[]).filter(
    (s) => new Date(s.changed_at).getTime() >= oldestShown
  );

  type DocRow = { id: string; name: string; versions: { id: string; document_id: string; version_no: number; change_note: string | null }[] | null };
  const docs = (documents ?? []) as unknown as DocRow[];

  const items = buildFeed(log, status, {
    tasks: new Map((tasks ?? []).map((t) => [t.id as string, t.title as string])),
    documents: new Map(docs.map((d) => [d.id, d.name])),
    versions: new Map(docs.flatMap((d) => (d.versions ?? []).map((v) => [v.id, v] as const))),
    comments: new Set((comments ?? []).map((c) => c.id as string)),
    people: new Map((people ?? []).map((p) => [p.id as string, (p.full_name as string) || (p.email as string)])),
    currency: () => currency,
  });

  // Day headings, worked out once on the server ("Today", "Yesterday", date)
  const now = new Date();
  const dayLabels = Object.fromEntries([...new Set(items.map((i) => i.day))].map((d) => [d, dayLabel(d, now)]));

  return { items, dayLabels, truncated, limit: TENDER_ACTIVITY_LIMIT };
}
