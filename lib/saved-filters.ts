// =====================================================================
//  lib/saved-filters.ts                                      Step 6.5
//  Turning a saved filter into a Tenders-list link and back.
//  A saved filter is plain text values: view, q and the filter params
//  of lib/tender-filters.ts. They are checked again every time they are
//  read, so an old or edited value can never break the list.
// =====================================================================

import { cleanSearch, isTenderView } from "@/lib/tenders";
import { filterParams, parseFilters, tendersUrl } from "@/lib/tender-filters";

export type SavedParams = Record<string, string>;

// Keep only valid values; the default tab (open) and empty ones drop out
export function normaliseSaved(raw: Record<string, unknown>): SavedParams {
  const out: SavedParams = {};
  const view = raw.view;
  if (isTenderView(view) && view !== "open") out.view = view;
  const q = cleanSearch(raw.q);
  if (q) out.q = q;
  const asStrings = Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === "string")) as Record<string, string>;
  for (const [k, v] of filterParams(parseFilters(asStrings))) out[k] = v;
  return out;
}

// The Tenders-list link for saved values (same form as the live URL,
// so "is this saved filter the one I'm looking at?" is a simple compare)
export function savedHref(raw: Record<string, unknown>): string {
  const p = normaliseSaved(raw);
  return tendersUrl(p.view ?? "open", p.q ?? "", parseFilters(p));
}
