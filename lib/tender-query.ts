// =====================================================================
//  lib/tender-query.ts                                       Step 7.1
//  ONE place that builds "the tender list" query — tab, search,
//  filters and sort — so the Tenders page and the Excel export always
//  show exactly the same tenders in the same order.
//
//  Reads with the signed-in person's permissions (RLS).
// =====================================================================

import type { createClient } from "@/lib/supabase/server";
import { TENDER_VIEWS, type TenderView } from "@/lib/tenders";
import { applyTenderFilters, type TenderFilters } from "@/lib/tender-filters";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export function tenderListQuery(
  supabase: Supabase,
  columns: string,
  opts: { view: TenderView; q: string; filters: TenderFilters; meId: string; now: Date }
) {
  let query = supabase.from("tenders").select(columns).is("archived_at", null);

  // Search + filters (same as the tab counts use)
  query = applyTenderFilters(query, opts.q, opts.filters, { meId: opts.meId, now: opts.now });

  // The tab
  const statuses = TENDER_VIEWS.find((v) => v.key === opts.view)?.statuses;
  if (statuses) query = query.in("status", statuses);

  // Order: chosen sort, or the tab's normal order
  const sort = opts.filters.sort ?? (opts.view === "open" ? "deadline" : "updated");
  if (sort === "deadline") query = query.order("submission_deadline", { ascending: true, nullsFirst: false });
  if (sort === "updated") query = query.order("updated_at", { ascending: false });
  if (sort === "value") query = query.order("estimated_value", { ascending: false, nullsFirst: false });
  if (sort === "reference") query = query.order("reference_no", { ascending: false });

  return query;
}
