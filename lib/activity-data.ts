// =====================================================================
//  lib/activity-data.ts                    *** SERVER ONLY ***
//  Loads activity and turns it into feed items (sentences are made in
//  lib/activity.ts):
//    loadTenderActivity()  the Activity tab of ONE tender     Step 5.2
//    loadGlobalActivity()  the Activity page, ALL tenders      Step 5.3
//                          (and the Dashboard's latest changes, Step 6.1)
//
//  Reads with the signed-in person's permissions (RLS).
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

  return { items, dayLabels: dayLabelsFor(items), truncated, limit: TENDER_ACTIVITY_LIMIT };
}

// Day headings, worked out once on the server ("Today", "Yesterday", date)
function dayLabelsFor(items: FeedItem[]): Record<string, string> {
  const now = new Date();
  return Object.fromEntries([...new Set(items.map((i) => i.day))].map((d) => [d, dayLabel(d, now)]));
}

// =====================================================================
//  ALL TENDERS (Activity page, admins and managers)           Step 5.3
//  One page = the latest 100 log rows. "Older activity" passes the id
//  of the last row shown (?before=<id>) to load the next 100.
// =====================================================================
export const GLOBAL_ACTIVITY_PAGE = 100;

type TenderRef = { id: string; reference_no: string; title: string; currency: string };

export type GlobalFeedData = FeedData & {
  tenders: Record<string, { reference_no: string; title: string }>; // for the "TND-… · title" line
  olderCursor: number | null; // ?before= for the next page; null = no older activity
};

// pageSize: 100 on the Activity page; the Dashboard asks for a few (Step 6.1)
export async function loadGlobalActivity(
  supabase: Supabase,
  before: number | null,
  pageSize: number = GLOBAL_ACTIVITY_PAGE
): Promise<GlobalFeedData> {
  // Paging: status changes are kept to the same time window as the log
  // rows on this page. The upper end is the time of the row we page from.
  let until: string | null = null;
  if (before) {
    const { data } = await supabase.from("activity_log").select("created_at").eq("id", before).maybeSingle();
    until = (data?.created_at as string | undefined) ?? null;
  }

  // 1. The log page, newest first, each row with its tender.
  //    Rows WITHOUT a tender are side effects of deleting a whole tender
  //    (its tasks, documents... deleted with it) — only the "deleted the
  //    tender" line itself is kept.
  let logQuery = supabase
    .from("activity_log")
    .select(
      `id, tender_id, action, entity_type, entity_id, details, created_at,
       actor:profiles!activity_log_actor_id_fkey(full_name, email),
       tender:tenders!activity_log_tender_id_fkey(id, reference_no, title, currency)`
    )
    .or("tender_id.not.is.null,entity_type.eq.tender")
    .order("id", { ascending: false })
    .limit(pageSize);
  if (before) logQuery = logQuery.lt("id", before);
  const { data: logData } = await logQuery;

  type GlobalRow = ActivityRow & { tender: TenderRef | null };
  const raw = (logData ?? []) as unknown as GlobalRow[];
  const log = raw.filter((r) => r.tender_id || r.entity_type === "tender");
  const hasMore = raw.length === pageSize;
  const oldest = hasMore ? raw[raw.length - 1].created_at : null;

  // 2. Status changes in the same window, and the current names of the
  //    tasks / documents / comments this page mentions
  const idsOf = (type: string) => [...new Set(log.filter((r) => r.entity_type === type && r.entity_id).map((r) => r.entity_id as string))];
  const taskIds = idsOf("task");
  const versionIds = idsOf("document_version");
  const commentIds = idsOf("comment");
  const none = Promise.resolve({ data: [] as Record<string, unknown>[] });

  let statusQuery = supabase
    .from("tender_status_history")
    .select(
      `id, tender_id, from_status, to_status, note, changed_at,
       changed_by:profiles!tender_status_history_changed_by_fkey(full_name, email),
       tender:tenders!tender_status_history_tender_id_fkey(id, reference_no, title, currency)`
    )
    .order("changed_at", { ascending: false })
    .limit(pageSize);
  if (oldest) statusQuery = statusQuery.gte("changed_at", oldest);
  if (until) statusQuery = statusQuery.lt("changed_at", until);

  const [{ data: statusData }, { data: tasks }, { data: versions }, { data: comments }, { data: people }] = await Promise.all([
    statusQuery,
    taskIds.length ? supabase.from("tasks").select("id, title").in("id", taskIds) : none,
    versionIds.length ? supabase.from("document_versions").select("id, document_id, version_no, change_note").in("id", versionIds) : none,
    commentIds.length ? supabase.from("comments").select("id").in("id", commentIds) : none,
    supabase.from("profiles").select("id, full_name, email"),
  ]);

  type VersionRow = { id: string; document_id: string; version_no: number; change_note: string | null };
  const versionRows = (versions ?? []) as unknown as VersionRow[];
  const docIds = [...new Set([...idsOf("document"), ...versionRows.map((v) => v.document_id)])];
  const { data: documents } = docIds.length ? await supabase.from("documents").select("id, name").in("id", docIds) : { data: [] };

  type GlobalStatusRow = StatusRow & { tender: TenderRef | null };
  const status = (statusData ?? []) as unknown as GlobalStatusRow[];

  // Tender names and currencies, from the rows themselves
  const tenderRefs = new Map<string, TenderRef>();
  for (const r of [...log, ...status]) if (r.tender) tenderRefs.set(r.tender.id, r.tender);

  const items = buildFeed(log, status, {
    tasks: new Map((tasks ?? []).map((t) => [t.id as string, t.title as string])),
    documents: new Map((documents ?? []).map((d) => [d.id as string, d.name as string])),
    versions: new Map(versionRows.map((v) => [v.id, v])),
    comments: new Set((comments ?? []).map((c) => c.id as string)),
    people: new Map((people ?? []).map((p) => [p.id as string, (p.full_name as string) || (p.email as string)])),
    currency: (tenderId) => (tenderId && tenderRefs.get(tenderId)?.currency) || "EUR",
  });

  return {
    items,
    dayLabels: dayLabelsFor(items),
    truncated: false, // paging instead (see olderCursor)
    limit: pageSize,
    tenders: Object.fromEntries([...tenderRefs].map(([id, t]) => [id, { reference_no: t.reference_no, title: t.title }])),
    olderCursor: hasMore ? raw[raw.length - 1].id : null,
  };
}
