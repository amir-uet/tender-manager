// =====================================================================
//  lib/tender-list-export.ts               *** SERVER ONLY ***  Step 7.4
//  Loads "the tender list as on screen" for the list exports:
//    Excel  app/api/export/tenders/route.ts       (Step 7.1)
//    PDF    app/api/export/tenders/pdf/route.ts   (Step 7.4)
//
//  Same URL parameters, tab, search, filters and sort as the Tenders
//  page (shared query: lib/tender-query.ts), so all three always list
//  exactly the same tenders in the same order.
//
//  Reads with the signed-in person's permissions (RLS).
// =====================================================================

import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { cleanSearch, isTenderView, TENDER_VIEWS, type TenderStatus, type TenderView } from "@/lib/tenders";
import type { Priority } from "@/lib/tender-input";
import { filterChips, parseFilters } from "@/lib/tender-filters";
import { tenderListQuery } from "@/lib/tender-query";

type Supabase = Awaited<ReturnType<typeof createClient>>;

// Everything either export shows about a tender
const COLUMNS = `reference_no, title, client_name, status, priority, category, estimated_value, currency,
  submission_deadline, outcome_date, outcome_reason, created_at, updated_at, description,
  owner:profiles!tenders_owner_id_fkey(full_name, email)`;

export type ListExportRow = {
  reference_no: string;
  title: string;
  client_name: string;
  status: TenderStatus;
  priority: Priority;
  category: string | null;
  estimated_value: number | null;
  currency: string;
  submission_deadline: string | null;
  outcome_date: string | null;
  outcome_reason: string | null;
  created_at: string;
  updated_at: string;
  description: string | null;
  owner: { full_name: string; email: string } | null;
};

export type TenderListExport = {
  view: TenderView;
  viewLabel: string;        // "Open", "All", ...
  q: string;                // the search words ("" = none)
  filterLabels: string[];   // ["Owner: me", "Priority: High"]
  tenders: ListExportRow[];
  truncated: boolean;       // more tenders matched than `limit`
};

/**
 * Loads the tenders for a list export, or returns { error } if the
 * database call failed. `limit` caps the number of rows.
 */
export async function loadTenderListExport(
  supabase: Supabase,
  searchParams: URLSearchParams,
  opts: { meId: string; now: Date; limit: number }
): Promise<TenderListExport | { error: string }> {
  // Same parameters as the Tenders page
  const params = Object.fromEntries(searchParams);
  const view: TenderView = isTenderView(params.view) ? params.view : "open";
  const q = cleanSearch(params.q);
  const filters = parseFilters(params);

  const [{ data, error }, { data: ownerRow }] = await Promise.all([
    // One extra row tells us whether there were more than `limit`
    tenderListQuery(supabase, COLUMNS, { view, q, filters, meId: opts.meId, now: opts.now }).limit(opts.limit + 1),
    // The filtered owner's name, to describe the filters in words
    filters.owner && filters.owner !== "me"
      ? supabase.from("profiles").select("full_name, email").eq("id", filters.owner).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (error) return { error: error.message };

  const rows = (data ?? []) as unknown as ListExportRow[];
  const owner = ownerRow as { full_name: string; email: string } | null;

  return {
    view,
    viewLabel: TENDER_VIEWS.find((v) => v.key === view)?.label ?? "Open",
    q,
    filterLabels: filterChips(view, q, filters, () => (owner ? owner.full_name || owner.email : "someone")).map((c) => c.label),
    tenders: rows.slice(0, opts.limit),
    truncated: rows.length > opts.limit,
  };
}
