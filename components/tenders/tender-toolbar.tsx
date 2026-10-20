// =====================================================================
//  components/tenders/tender-toolbar.tsx
//  Above the tender list:
//    Tabs (Open / Submitted / Won / Lost / All, with counts)
//    Search box                                   [Filters]  (Step 6.3)
//    Export → Excel file of exactly this list               (Step 7.1)
//             … or a PDF of it (menu)                        (Step 7.4)
//    Saved filters, one click each; save the current ones  (Step 6.5)
//    Filter chips, one per active filter, × removes it   (Step 6.3)
//
//  Everything lives in the URL (/tenders?view=won&q=nordic&due=7d), so
//  a filtered list can be bookmarked or shared. Switching tabs or
//  searching keeps the filters.
//
//  STEP 9.1 CHANGE: on phones the search box gets its own row; filter
//  chips and "Clear all" are 28 px tall; the active tab (Open, Won…)
//  stays in view when the tab row scrolls sideways.
// =====================================================================

import Link from "next/link";
import { Search, X } from "lucide-react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";
import { TenderFilterPanel } from "@/components/tenders/tender-filter-panel";
import { ExportMenu } from "@/components/tenders/export-menu";
import { SavedFilters } from "@/components/tenders/saved-filters";
import { ScrollStrip } from "@/components/layout/scroll-strip";
import { TENDER_VIEWS, type TenderView } from "@/lib/tenders";
import { EMPTY_FILTERS, filterChips, filterParams, tendersUrl, type TenderFilters } from "@/lib/tender-filters";
import { normaliseSaved } from "@/lib/saved-filters";

type Props = {
  view: TenderView;
  q: string;
  counts: Record<TenderView, number>;
  filters: TenderFilters;
  owners: { id: string; name: string }[];
  clients: string[];
  categories: string[];
  meId: string;
  saved: { id: string; name: string; href: string }[]; // Step 6.5
  exportHref: string; // Step 7.1: Excel download of exactly this list (the PDF link is made from it)
};

export function TenderToolbar({ view, q, counts, filters, owners, clients, categories, meId, saved, exportHref }: Props) {
  const ownerName = (id: string) => owners.find((o) => o.id === id)?.name ?? "someone";
  const chips = filterChips(view, q, filters, ownerName);

  // What "Save these filters" would store, and a readable summary of it
  const currentParams = normaliseSaved({ view, q, ...Object.fromEntries(filterParams(filters)) });
  const summary = [
    `${TENDER_VIEWS.find((v) => v.key === view)?.label ?? "Open"} tenders`,
    q && `Search: “${q}”`,
    ...chips.map((c) => c.label),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {/* Tabs scroll sideways on narrow phones instead of wrapping;
            Step 9.1: the active tab is kept in view (ScrollStrip) */}
        <ScrollStrip label="Tender views" activeKey={view} className="-mx-4 w-[calc(100%+2rem)] overflow-x-auto px-4 lg:mx-0 lg:mr-auto lg:w-auto lg:px-0">
          <ul className="flex w-max gap-1 rounded-lg bg-muted p-1">
            {TENDER_VIEWS.map((v) => {
              const active = v.key === view;
              return (
                <li key={v.key}>
                  <Link
                    href={tendersUrl(v.key, q, filters)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "bg-background font-medium text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {v.label}
                    <span className="text-xs tabular-nums text-muted-foreground">{counts[v.key]}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </ScrollStrip>

        {/* Search: every word must appear in the title, client, reference or description */}
        {/* lg:w-64 (Step 7.4): leaves room for the Export menu on one row.
            Step 9.1: on phones the search box gets a whole row (w-full), so
            it isn't squeezed; Filters and Export sit on the row below. */}
        <form action="/tenders" method="get" role="search" className="relative w-full min-w-0 sm:w-auto sm:flex-1 lg:w-64 lg:flex-none">
          {view !== "open" && <input type="hidden" name="view" value={view} />}
          {/* Keep the active filters when searching */}
          {filterParams(filters).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search tenders"
            aria-label="Search tenders: title, client, reference or description"
            className="h-9 w-full rounded-md border border-input bg-background pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
        </form>

        {/* Button + panel; the panel opens full-width on its own row */}
        <TenderFilterPanel
          view={view}
          q={q}
          filters={filters}
          owners={owners}
          clients={clients}
          categories={categories}
          meId={meId}
        />

        {/* Export exactly what's listed (tab + search + filters):
            PDF list (Step 7.4) or Excel workbook (Step 7.1) */}
        <ExportMenu
          excelHref={exportHref}
          pdfHref={exportHref.replace("/api/export/tenders", "/api/export/tenders/pdf")}
        />
      </div>

      {/* Saved filters (hidden when there are none and nothing to save) */}
      <SavedFilters saved={saved} currentHref={tendersUrl(view, q, filters)} currentParams={currentParams} summary={summary} />

      {/* Active filters as removable chips */}
      {chips.length > 0 && (
        <ul aria-label="Active filters" className="flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <li key={c.key}>
              <Link
                href={c.href}
                aria-label={`Remove filter: ${c.label}`}
                className="inline-flex min-h-7 items-center gap-1 rounded-full border bg-background pr-2 pl-3 text-xs text-foreground hover:border-primary/40"
              >
                {c.label}
                <X className="size-3.5 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
          <li>
            <Link href={tendersUrl(view, q, EMPTY_FILTERS)} className="inline-flex min-h-7 items-center px-1 text-xs font-medium text-primary hover:underline">
              Clear all
            </Link>
          </li>
        </ul>
      )}
    </div>
  );
}
