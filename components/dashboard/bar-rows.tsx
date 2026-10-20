// =====================================================================
//  components/dashboard/bar-rows.tsx                         Step 6.2
//  Horizontal bar chart: one row per item, name on the left, a bar
//  that grows from the left, and the value at the bar's tip.
//
//  Look (same for every chart in the app):
//    bars 20px thick, rounded only at the value end, square at the
//    start; the longest bar leaves room for its value label.
//  layout "inline" (default): the name column is as wide as the longest
//    name (max 45% of the card) and shared by all rows (CSS subgrid), so
//    bars start in line.
//  layout "stacked": the name sits on its own line above a full-width
//    bar — for long names in a narrow card (e.g. client names).
//  Hover or keyboard focus on a row shows a tooltip with the details.
// =====================================================================
"use client";

import { useState } from "react";
import { cn } from "cn";
import { ChartTooltip } from "@/components/dashboard/chart-card";

export type BarRow = {
  key: string;
  label: string;
  value: number;       // bar length
  display: string;     // text at the bar tip, e.g. "2" or "€120K"
  color: string;
  tooltip: { title: string; rows: { color?: string; value: string; label: string }[] };
  ariaLabel: string;   // read out by screen readers, e.g. "In progress: 2 tenders"
  muted?: boolean;     // e.g. the "Other clients" row
};

type Props = {
  rows: BarRow[];
  label: string;
  // Room kept after the longest bar for its value label:
  // "count" ≈ 2 digits, "money" ≈ "SEK 450K"
  valueSize?: "count" | "money";
  layout?: "inline" | "stacked";
};

export function BarRows({ rows, label, valueSize = "count", layout = "inline" }: Props) {
  const stacked = layout === "stacked";
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(...rows.map((r) => r.value), 0);
  const reserve = valueSize === "money" ? "4.5rem" : "2rem";

  return (
    <ul aria-label={label} className={stacked ? "space-y-2.5" : "grid grid-cols-[fit-content(45%)_1fr] gap-x-3 gap-y-2"}>
      {rows.map((r) => {
        const ratio = max > 0 ? r.value / max : 0;
        return (
          <li
            key={r.key}
            tabIndex={0}
            aria-label={r.ariaLabel}
            onPointerEnter={() => setActive(r.key)}
            onPointerLeave={() => setActive((a) => (a === r.key ? null : a))}
            onFocus={() => setActive(r.key)}
            onBlur={() => setActive((a) => (a === r.key ? null : a))}
            // The whole row is the hover target (bigger than the bar).
            // subgrid = use the list's two columns, so all rows line up.
            className={cn(
              "relative rounded-sm py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring",
              stacked ? "block space-y-1" : "col-span-2 grid grid-cols-subgrid items-center"
            )}
          >
            <span className={cn("block truncate text-sm", r.muted ? "text-muted-foreground" : "text-foreground")} title={r.label}>
              {r.label}
            </span>
            <span className="flex min-w-0 items-center gap-2">
              {r.value > 0 && (
                <span
                  aria-hidden
                  // 20px bars beside names; 12px under names (stacked)
                  className={cn(
                    "shrink-0 rounded-r-[4px] transition-opacity",
                    stacked ? "h-3" : "h-5",
                    active && active !== r.key && "opacity-60"
                  )}
                  style={{ width: `calc((100% - ${reserve}) * ${ratio})`, backgroundColor: r.color }}
                />
              )}
              <span className="text-xs font-medium whitespace-nowrap tabular-nums text-foreground">{r.display}</span>
            </span>

            {active === r.key && <ChartTooltip title={r.tooltip.title} rows={r.tooltip.rows} className="bottom-full left-0 mb-1" />}
          </li>
        );
      })}
    </ul>
  );
}
