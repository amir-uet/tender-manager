// =====================================================================
//  components/tenders/tender-toolbar.tsx
//  Tabs (Open / Submitted / Won / Lost / All, with counts) and the
//  search box above the tender list.
//
//  No JavaScript needed: the tabs are plain links and the search box is
//  a normal GET form. Everything lives in the URL
//  (/tenders?view=won&q=nordic), so a filtered list can be bookmarked
//  or shared with a colleague.
// =====================================================================

import Link from "next/link";
import { Search } from "lucide-react";
import { cn } from "cn";
import { TENDER_VIEWS, type TenderView } from "@/lib/tenders";

type Props = {
  view: TenderView;
  q: string;
  counts: Record<TenderView, number>;
};

export function TenderToolbar({ view, q, counts }: Props) {
  // Keep the search text when switching tabs
  const hrefFor = (key: TenderView) => {
    const params = new URLSearchParams();
    if (key !== "open") params.set("view", key);
    if (q) params.set("q", q);
    const qs = params.toString();
    return qs ? `/tenders?${qs}` : "/tenders";
  };

  return (
    <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      {/* Tabs scroll sideways on narrow phones instead of wrapping */}
      <nav aria-label="Tender views" className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
        <ul className="flex w-max gap-1 rounded-lg bg-muted p-1">
          {TENDER_VIEWS.map((v) => {
            const active = v.key === view;
            return (
              <li key={v.key}>
                <Link
                  href={hrefFor(v.key)}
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
      </nav>

      {/* Search: title, client or reference number */}
      <form action="/tenders" method="get" role="search" className="relative lg:w-72">
        {view !== "open" && <input type="hidden" name="view" value={view} />}
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Search title, client or reference"
          aria-label="Search tenders"
          className="h-9 w-full rounded-md border border-input bg-background pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        />
      </form>
    </div>
  );
}
