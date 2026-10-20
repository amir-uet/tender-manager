// =====================================================================
//  lib/search.ts                                             Step 6.4
//  Search everywhere at once (the box in the header → /search?q=...):
//
//    Tenders    title, client, reference, description
//    Tasks      title, description
//    Documents  document name
//    Comments   comment text
//
//  Same rule as the Tenders list: EVERY word you type must appear
//  (in any of the fields, any order); partial words work ("logis"
//  finds "Logistics"). Things on archived tenders are left out.
//
//  The text helpers at the bottom (excerpt, highlight) are plain
//  functions, used to show WHERE the words were found.
// =====================================================================

import type { createClient } from "@/lib/supabase/server";
import { searchWords } from "@/lib/tender-filters";
import type { TenderStatus } from "@/lib/tenders";

type Supabase = Awaited<ReturnType<typeof createClient>>;

// Results shown per group (one more is loaded to know "there are more")
export const SEARCH_GROUP_LIMIT = 10;

type TenderRef = { id: string; reference_no: string; title: string; archived_at: string | null };

export type TenderHit = { id: string; reference_no: string; title: string; client_name: string; status: TenderStatus; description: string | null };
export type TaskHit = { id: string; title: string; description: string | null; status: "open" | "done"; due_date: string | null; tender: TenderRef };
export type DocumentHit = { id: string; name: string; category: string; tender: TenderRef };
export type CommentHit = { id: string; body: string; created_at: string; author: { full_name: string; email: string } | null; tender: TenderRef };

export type Group<T> = { items: T[]; more: boolean };
export type SearchResults = {
  words: string[];
  tenders: Group<TenderHit>;
  tasks: Group<TaskHit>;
  documents: Group<DocumentHit>;
  comments: Group<CommentHit>;
  total: number; // shown items
};

// Every word must match one of the fields (PostgREST filter, see
// lib/tender-filters.ts for how this works)
export function wordsFilter(words: string[], fields: string[]): string | null {
  if (words.length === 0) return null;
  const anyField = (w: string) => fields.map((f) => `${f}.ilike.%${w}%`).join(",");
  return words.length === 1 ? anyField(words[0]) : `and(${words.map((w) => `or(${anyField(w)})`).join(",")})`;
}

// Keep LIMIT items; tell whether more exist; drop archived tenders' items
function group<T>(rows: T[] | null, isLive: (row: T) => boolean = () => true): Group<T> {
  const live = (rows ?? []).filter(isLive);
  return { items: live.slice(0, SEARCH_GROUP_LIMIT), more: live.length > SEARCH_GROUP_LIMIT };
}

export async function searchEverything(supabase: Supabase, q: string): Promise<SearchResults> {
  const words = searchWords(q);
  const take = SEARCH_GROUP_LIMIT + 1;
  // A tender link through each table's tender_id (named, to be explicit)
  const tenderOf = (fk: string) => `tender:tenders!${fk}(id, reference_no, title, archived_at)`;

  const [tenders, tasks, documents, comments] = await Promise.all([
    supabase
      .from("tenders")
      .select("id, reference_no, title, client_name, status, description")
      .is("archived_at", null)
      .or(wordsFilter(words, ["title", "client_name", "reference_no", "description"])!)
      .order("updated_at", { ascending: false })
      .limit(take),
    supabase
      .from("tasks")
      .select(`id, title, description, status, due_date, ${tenderOf("tasks_tender_id_fkey")}`)
      .or(wordsFilter(words, ["title", "description"])!)
      .order("created_at", { ascending: false })
      .limit(take),
    supabase
      .from("documents")
      .select(`id, name, category, ${tenderOf("documents_tender_id_fkey")}`)
      .or(wordsFilter(words, ["name"])!)
      .order("updated_at", { ascending: false })
      .limit(take),
    supabase
      .from("comments")
      .select(`id, body, created_at, author:profiles!comments_author_id_fkey(full_name, email), ${tenderOf("comments_tender_id_fkey")}`)
      .or(wordsFilter(words, ["body"])!)
      .order("created_at", { ascending: false })
      .limit(take),
  ]);

  const onLiveTender = (r: { tender: TenderRef | null }) => !!r.tender && !r.tender.archived_at;
  const result = {
    words,
    tenders: group(tenders.data as unknown as TenderHit[] | null),
    tasks: group(tasks.data as unknown as TaskHit[] | null, onLiveTender),
    documents: group(documents.data as unknown as DocumentHit[] | null, onLiveTender),
    comments: group(comments.data as unknown as CommentHit[] | null, onLiveTender),
  };
  return {
    ...result,
    total: result.tenders.items.length + result.tasks.items.length + result.documents.items.length + result.comments.items.length,
  };
}

// =====================================================================
//  TEXT HELPERS
// =====================================================================
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// A piece of long text around the first matching word:
//   "…two reference letters are in, waiting for the third one…"
export function excerpt(text: string, words: string[], max = 160): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const lower = flat.toLowerCase();
  const hits = words.map((w) => lower.indexOf(w)).filter((i) => i >= 0);
  const first = hits.length ? Math.min(...hits) : 0;
  // Start a little before the match, at a word boundary
  let start = Math.max(0, first - 50);
  if (start > 0) {
    const space = flat.indexOf(" ", start);
    start = space >= 0 && space < first ? space + 1 : start;
  }
  let end = Math.min(flat.length, start + max);
  if (end < flat.length) {
    const space = flat.lastIndexOf(" ", end);
    end = space > start + max / 2 ? space : end;
  }
  return `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`;
}

// Split text into parts so the matching words can be highlighted
export function highlightParts(text: string, words: string[]): { text: string; hit: boolean }[] {
  const useful = words.filter(Boolean).sort((a, b) => b.length - a.length);
  if (useful.length === 0) return [{ text, hit: false }];
  // One capture group → odd positions in split() are the matches
  const pattern = new RegExp(`(${useful.map(escapeRegExp).join("|")})`, "i");
  return text
    .split(pattern)
    .map((t, i) => ({ text: t, hit: i % 2 === 1 }))
    .filter((p) => p.text !== "");
}

// Does any word appear in this text? (to decide whether to show it)
export function mentionsAny(text: string | null | undefined, words: string[]): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  return words.some((w) => lower.includes(w));
}
