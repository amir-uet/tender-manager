// =====================================================================
//  lib/tender-filters.ts                                     Step 6.3
//  Search and filters for the Tenders list. Everything lives in the
//  URL, so a filtered list can be bookmarked or shared:
//
//    /tenders?view=open&q=nordic erp&owner=me&due=7d&sort=value
//
//    q         words to find (all must appear, in any order, anywhere
//              in the title, client, reference or description; partial
//              words work: "logis" finds "Logistics")
//    owner     me | <person id>
//    client    exact client name
//    category  exact category
//    priority  low | medium | high
//    due       overdue | 7d | 30d | none      (submission deadline)
//    min, max  estimated value range (the number, any currency)
//    sort      deadline | updated | value | reference
//
//  Plain functions only (no database), used by the page (server) and
//  the Filters panel (browser).
// =====================================================================

export type DueFilter = "overdue" | "7d" | "30d" | "none";
export type SortKey = "deadline" | "updated" | "value" | "reference";
export type PriorityKey = "low" | "medium" | "high";

export type TenderFilters = {
  owner: string | null;
  client: string | null;
  category: string | null;
  priority: PriorityKey | null;
  due: DueFilter | null;
  min: number | null;
  max: number | null;
  sort: SortKey | null; // null = the view's normal order
};

export const EMPTY_FILTERS: TenderFilters = {
  owner: null, client: null, category: null, priority: null, due: null, min: null, max: null, sort: null,
};

export const DUE_LABELS: Record<DueFilter, string> = {
  overdue: "Overdue",
  "7d": "Due in the next 7 days",
  "30d": "Due in the next 30 days",
  none: "No deadline",
};

export const SORT_LABELS: Record<SortKey, string> = {
  deadline: "Deadline, soonest first",
  updated: "Recently updated",
  value: "Value, highest first",
  reference: "Reference, newest first",
};

const PRIORITY_KEYS: PriorityKey[] = ["low", "medium", "high"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Text from the URL: trimmed, max 120 characters, empty → null
function text(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.trim().slice(0, 120);
  return t || null;
}

// A whole, non-negative number (commas and spaces allowed: "50,000")
function amount(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[\s,]/g, "");
  if (!/^\d{1,13}(\.\d+)?$/.test(cleaned)) return null;
  return Number(cleaned);
}

// Read the filters from the URL; anything invalid is ignored
export function parseFilters(params: Record<string, string | string[] | undefined>): TenderFilters {
  const get = (k: string) => (Array.isArray(params[k]) ? params[k]![0] : params[k]);
  const owner = text(get("owner"));
  const priority = get("priority");
  const due = get("due");
  const sort = get("sort");
  let min = amount(get("min"));
  let max = amount(get("max"));
  if (min !== null && max !== null && min > max) [min, max] = [max, min]; // swapped by mistake
  return {
    owner: owner === "me" || (owner && UUID.test(owner)) ? owner : null,
    client: text(get("client")),
    category: text(get("category")),
    priority: PRIORITY_KEYS.includes(priority as PriorityKey) ? (priority as PriorityKey) : null,
    due: due && due in DUE_LABELS ? (due as DueFilter) : null,
    min,
    max,
    sort: sort && sort in SORT_LABELS ? (sort as SortKey) : null,
  };
}

// The filters as URL parameters (empty ones left out)
export function filterParams(f: TenderFilters): [string, string][] {
  const out: [string, string][] = [];
  if (f.owner) out.push(["owner", f.owner]);
  if (f.client) out.push(["client", f.client]);
  if (f.category) out.push(["category", f.category]);
  if (f.priority) out.push(["priority", f.priority]);
  if (f.due) out.push(["due", f.due]);
  if (f.min !== null) out.push(["min", String(f.min)]);
  if (f.max !== null) out.push(["max", String(f.max)]);
  if (f.sort) out.push(["sort", f.sort]);
  return out;
}

// Full list URL: view + search + filters
export function tendersUrl(view: string, q: string, f: TenderFilters): string {
  const params = new URLSearchParams();
  if (view !== "open") params.set("view", view);
  if (q) params.set("q", q);
  for (const [k, v] of filterParams(f)) params.set(k, v);
  const qs = params.toString();
  return qs ? `/tenders?${qs}` : "/tenders";
}

// How many filters are on (sort doesn't count — it hides nothing)
export function activeFilterCount(f: TenderFilters): number {
  return filterParams(f).filter(([k]) => k !== "sort").length;
}

// One chip per active filter, each with the URL that removes it
export function filterChips(
  view: string,
  q: string,
  f: TenderFilters,
  ownerName: (id: string) => string
): { key: string; label: string; href: string }[] {
  const chips: { key: string; label: string; href: string }[] = [];
  const without = (patch: Partial<TenderFilters>) => tendersUrl(view, q, { ...f, ...patch });
  const money = (n: number) => new Intl.NumberFormat("en-GB").format(n);
  if (f.owner) chips.push({ key: "owner", label: `Owner: ${f.owner === "me" ? "me" : ownerName(f.owner)}`, href: without({ owner: null }) });
  if (f.client) chips.push({ key: "client", label: `Client: ${f.client}`, href: without({ client: null }) });
  if (f.category) chips.push({ key: "category", label: `Category: ${f.category}`, href: without({ category: null }) });
  if (f.priority) chips.push({ key: "priority", label: `Priority: ${f.priority[0].toUpperCase()}${f.priority.slice(1)}`, href: without({ priority: null }) });
  if (f.due) chips.push({ key: "due", label: DUE_LABELS[f.due], href: without({ due: null }) });
  if (f.min !== null || f.max !== null) {
    const label =
      f.min !== null && f.max !== null ? `Value ${money(f.min)}–${money(f.max)}`
      : f.min !== null ? `Value from ${money(f.min)}`
      : `Value up to ${money(f.max!)}`;
    chips.push({ key: "value", label, href: without({ min: null, max: null }) });
  }
  if (f.sort) chips.push({ key: "sort", label: `Sorted: ${SORT_LABELS[f.sort].toLowerCase()}`, href: without({ sort: null }) });
  return chips;
}

// ---------------------------------------------------------------------
// Search words → one database filter
//   "nordic erp" must find a tender whose CLIENT says Nordic and whose
//   TITLE says ERP. So: every word must match one of the four fields.
//   In PostgREST's filter language that is
//     and( or(title~nordic, client~nordic, ...), or(title~erp, ...) )
//   wrapped in an "or" with a single member, so it fits .or().
// ---------------------------------------------------------------------
const SEARCH_FIELDS = ["title", "client_name", "reference_no", "description"];

export function searchWords(q: string): string[] {
  return [...new Set(q.toLowerCase().split(/\s+/).filter(Boolean))].slice(0, 6);
}

export function searchFilter(q: string): string | null {
  const words = searchWords(q);
  if (words.length === 0) return null;
  // Words come from cleanSearch(): no % _ , ( ) * \ " ' : characters
  const anyField = (w: string) => SEARCH_FIELDS.map((f) => `${f}.ilike.%${w}%`).join(",");
  if (words.length === 1) return anyField(words[0]);
  return `and(${words.map((w) => `or(${anyField(w)})`).join(",")})`;
}

// ---------------------------------------------------------------------
// Apply the filters to a Supabase query (list AND tab counts)
// ---------------------------------------------------------------------
type FilterChain = {
  eq(column: string, value: string): FilterChain;
  gte(column: string, value: string | number): FilterChain;
  lte(column: string, value: string | number): FilterChain;
  lt(column: string, value: string): FilterChain;
  is(column: string, value: null): FilterChain;
  or(filters: string): FilterChain;
};

export function applyTenderFilters<Q>(query: Q, q: string, f: TenderFilters, opts: { meId: string; now: Date }): Q {
  let r = query as unknown as FilterChain;
  const search = searchFilter(q);
  if (search) r = r.or(search);
  if (f.owner) r = r.eq("owner_id", f.owner === "me" ? opts.meId : f.owner);
  if (f.client) r = r.eq("client_name", f.client);
  if (f.category) r = r.eq("category", f.category);
  if (f.priority) r = r.eq("priority", f.priority);
  if (f.min !== null) r = r.gte("estimated_value", f.min);
  if (f.max !== null) r = r.lte("estimated_value", f.max);
  if (f.due) {
    const now = opts.now.toISOString();
    const inDays = (d: number) => new Date(opts.now.getTime() + d * 86_400_000).toISOString();
    if (f.due === "overdue") r = r.lt("submission_deadline", now);
    if (f.due === "7d") r = r.gte("submission_deadline", now).lte("submission_deadline", inDays(7));
    if (f.due === "30d") r = r.gte("submission_deadline", now).lte("submission_deadline", inDays(30));
    if (f.due === "none") r = r.is("submission_deadline", null);
  }
  return r as unknown as Q;
}
