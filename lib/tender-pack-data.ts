// =====================================================================
//  lib/tender-pack-data.ts                 *** SERVER ONLY ***  Step 7.2
//  Everything about ONE tender, loaded in one go, for the exports:
//    Step 7.2  Excel pack   (app/api/export/tenders/[id]/route.ts)
//    Step 7.3  PDF summary  (uses the same data, so both always agree)
//
//  Reads with the signed-in person's permissions (RLS): everyone only
//  exports what they can already see on screen. Archived tenders are
//  treated as "not found", exactly like the tender page.
// =====================================================================

import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { TenderStatus } from "@/lib/tenders";
import type { Priority } from "@/lib/tender-input";
import { DOCUMENT_CATEGORIES, type DocumentCategory } from "@/lib/documents";

type Supabase = Awaited<ReturnType<typeof createClient>>;

// A person as the exports show them: their name, or email if no name
export type PackPerson = { id: string; name: string } | null;

export type PackTender = {
  id: string;
  reference_no: string;
  title: string;
  client_name: string;
  description: string | null;
  category: string | null;
  status: TenderStatus;
  priority: Priority;
  estimated_value: number | null;
  currency: string;
  submission_deadline: string | null;
  outcome_date: string | null;
  outcome_reason: string | null;
  outcome_note: string | null;
  created_at: string;
  updated_at: string;
  owner: PackPerson;
  creator: PackPerson;
};

export type PackTask = {
  title: string;
  description: string | null;
  status: "open" | "done";
  priority: Priority;
  due_date: string | null;      // "2026-10-30" (date only)
  completed_at: string | null;
  assignee: PackPerson;
};

export type PackVersion = {
  version_no: number;
  file_name: string;
  file_size: number;
  change_note: string | null;
  uploaded_at: string;
  uploader: PackPerson;
  is_current: boolean;
};

export type PackDocument = {
  name: string;
  category: DocumentCategory;
  versions: PackVersion[]; // newest first
  current: PackVersion | null;
};

export type PackStatusChange = {
  from_status: TenderStatus | null; // null = the tender was created
  to_status: TenderStatus;
  note: string | null;
  changed_at: string;
  changed_by: PackPerson;
};

export type TenderPack = {
  tender: PackTender;
  team: { person: PackPerson; role: "lead" | "contributor" }[]; // owner not repeated
  tasks: PackTask[];
  documents: PackDocument[];
  history: PackStatusChange[]; // oldest first
  commentCount: number;
};

// Raw person shape from Supabase → PackPerson
type RawPerson = { id: string; full_name: string | null; email: string } | null;
const person = (p: RawPerson): PackPerson => (p ? { id: p.id, name: p.full_name || p.email } : null);

// Order of document sections = order on the Documents tab
const CATEGORY_ORDER = DOCUMENT_CATEGORIES.map((c) => c.key);

/**
 * Loads one tender with its team, tasks, documents (all versions) and
 * status history. Returns null if it doesn't exist, is archived, or the
 * id isn't a valid id.
 */
export async function loadTenderPack(supabase: Supabase, id: string): Promise<TenderPack | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;

  // Two links exist from most tables to "profiles" (e.g. owner and
  // creator), so each one names the link it means: "!<foreign key>".
  const [{ data: t }, { data: teamRows }, { data: taskRows }, { data: docRows }, { data: historyRows }, { count: commentCount }] =
    await Promise.all([
      supabase
        .from("tenders")
        .select(
          `id, reference_no, title, client_name, description, category, status, priority,
           estimated_value, currency, submission_deadline, outcome_date, outcome_reason, outcome_note,
           created_at, updated_at,
           owner:profiles!tenders_owner_id_fkey(id, full_name, email),
           creator:profiles!tenders_created_by_fkey(id, full_name, email)`
        )
        .eq("id", id)
        .is("archived_at", null)
        .maybeSingle(),
      supabase
        .from("tender_members")
        .select("role_on_tender, added_at, person:profiles!tender_members_user_id_fkey(id, full_name, email)")
        .eq("tender_id", id)
        .order("added_at"),
      // Same order as the Tasks tab: soonest due first, no date last
      supabase
        .from("tasks")
        .select("title, description, status, priority, due_date, completed_at, created_at, assignee:profiles!tasks_assignee_id_fkey(id, full_name, email)")
        .eq("tender_id", id)
        .order("due_date", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: true }),
      supabase
        .from("documents")
        .select(
          `name, category, current_version_id,
           versions:document_versions!document_versions_document_id_fkey(id, version_no, file_name, file_size,
             change_note, uploaded_at, uploader:profiles!document_versions_uploaded_by_fkey(id, full_name, email))`
        )
        .eq("tender_id", id)
        .order("name"),
      // Oldest first; "id" breaks ties when two changes share a timestamp
      supabase
        .from("tender_status_history")
        .select("from_status, to_status, note, changed_at, changed_by:profiles!tender_status_history_changed_by_fkey(id, full_name, email)")
        .eq("tender_id", id)
        .order("changed_at", { ascending: true })
        .order("id", { ascending: true }),
      // Only the number of comments (head: true = no rows downloaded)
      supabase.from("comments").select("id", { count: "exact", head: true }).eq("tender_id", id),
    ]);

  if (!t) return null;
  const raw = t as unknown as Omit<PackTender, "owner" | "creator"> & { owner: RawPerson; creator: RawPerson };
  const tender: PackTender = { ...raw, owner: person(raw.owner), creator: person(raw.creator) };

  // ---- Team: everyone except the owner (shown separately) ----
  const team = ((teamRows ?? []) as unknown as { role_on_tender: "lead" | "contributor"; person: RawPerson }[])
    .filter((r) => r.person && r.person.id !== tender.owner?.id)
    .map((r) => ({ person: person(r.person), role: r.role_on_tender }));

  // ---- Tasks ----
  const tasks = ((taskRows ?? []) as unknown as (Omit<PackTask, "assignee"> & { assignee: RawPerson })[]).map((r) => ({
    title: r.title,
    description: r.description,
    status: r.status,
    priority: r.priority,
    due_date: r.due_date,
    completed_at: r.completed_at,
    assignee: person(r.assignee),
  }));

  // ---- Documents: sections in tab order, A–Z inside; versions newest first ----
  type RawVersion = Omit<PackVersion, "uploader" | "is_current"> & { id: string; uploader: RawPerson };
  type RawDoc = { name: string; category: DocumentCategory; current_version_id: string | null; versions: RawVersion[] | null };
  const documents = ((docRows ?? []) as unknown as RawDoc[])
    .map((d): PackDocument => {
      const versions = [...(d.versions ?? [])]
        .sort((a, b) => b.version_no - a.version_no)
        .map((v) => ({
          version_no: v.version_no,
          file_name: v.file_name,
          file_size: Number(v.file_size),
          change_note: v.change_note,
          uploaded_at: v.uploaded_at,
          uploader: person(v.uploader),
          is_current: v.id === d.current_version_id,
        }));
      return { name: d.name, category: d.category, versions, current: versions.find((v) => v.is_current) ?? versions[0] ?? null };
    })
    .sort(
      (a, b) =>
        CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) ||
        a.name.localeCompare(b.name)
    );

  // ---- Status history ----
  const history = ((historyRows ?? []) as unknown as (Omit<PackStatusChange, "changed_by"> & { changed_by: RawPerson })[]).map(
    (h) => ({ ...h, changed_by: person(h.changed_by) })
  );

  return { tender, team, tasks, documents, history, commentCount: commentCount ?? 0 };
}
