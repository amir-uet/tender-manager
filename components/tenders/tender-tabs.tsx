// =====================================================================
//  components/tenders/tender-tabs.tsx
//  Tabs on the tender detail page. Plain links (?tab=...), so a tab
//  can be bookmarked or shared, and the page works without JavaScript.
//
//  STEP 3.1: optional counts next to a tab label (e.g. open tasks).
//  STEP 5.1: new "Comments" tab.
//  STEP 9.1: on phones the row scrolls sideways and keeps the active tab
//  in view (components/layout/scroll-strip.tsx).
// =====================================================================

import Link from "next/link";
import { cn } from "cn";
import { ScrollStrip } from "@/components/layout/scroll-strip";

export const TENDER_TABS = [
  { key: "overview", label: "Overview" },
  { key: "tasks", label: "Tasks" },
  { key: "documents", label: "Documents" },
  { key: "comments", label: "Comments" },
  { key: "activity", label: "Activity" },
] as const;

export type TenderTab = (typeof TENDER_TABS)[number]["key"];

export function isTenderTab(value: unknown): value is TenderTab {
  return TENDER_TABS.some((t) => t.key === value);
}

export function TenderTabs({
  tenderId,
  active,
  counts = {},
}: {
  tenderId: string;
  active: TenderTab;
  counts?: Partial<Record<TenderTab, number>>;
}) {
  return (
    <ScrollStrip label="Tender sections" activeKey={active} className="-mx-4 mb-6 overflow-x-auto border-b px-4 md:mx-0 md:px-0">
      <ul className="flex w-max gap-6">
        {TENDER_TABS.map((tab) => {
          const isActive = tab.key === active;
          return (
            <li key={tab.key}>
              <Link
                href={tab.key === "overview" ? `/tenders/${tenderId}` : `/tenders/${tenderId}?tab=${tab.key}`}
                aria-current={isActive ? "page" : undefined}
                scroll={false}
                className={cn(
                  // -mb-px lets the active underline sit on top of the border
                  "-mb-px block border-b-2 py-2.5 text-sm outline-none transition-colors focus-visible:text-foreground",
                  isActive
                    ? "border-primary font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                {tab.label}
                {!!counts[tab.key] && (
                  <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-xs tabular-nums text-muted-foreground">
                    {counts[tab.key]}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </ScrollStrip>
  );
}
