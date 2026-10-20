// =====================================================================
//  components/dashboard/chart-card.tsx                       Step 6.2
//  The white box around each chart: title, short description, an
//  optional legend, and a Chart / Table switch. The Table view shows
//  exactly the same numbers as plain text — for screen readers, for
//  copying, and for anyone who prefers numbers to bars.
//
//  STEP 9.1 CHANGE: the Chart / Table switch is 28 px tall.
// =====================================================================
"use client";

import { useState } from "react";
import { cn } from "cn";

type Props = {
  title: string;
  description?: string;
  legend?: React.ReactNode;
  footnote?: React.ReactNode;
  chart: React.ReactNode;
  table: React.ReactNode;
  className?: string;
};

export function ChartCard({ title, description, legend, footnote, chart, table, className }: Props) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const id = `chart-${title.toLowerCase().replace(/\W+/g, "-")}`;

  return (
    <section aria-labelledby={id} className={cn("rounded-lg border bg-background", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b px-5 py-3">
        <div className="min-w-0">
          <h2 id={id} className="text-base font-semibold">{title}</h2>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
        {/* Chart / Table switch (screen only — on paper it's just noise, Step 7.6) */}
        <div role="group" aria-label={`${title}: show as`} className="flex shrink-0 rounded-md border p-0.5 text-xs print:hidden">
          {(["chart", "table"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={cn(
                // Step 9.1: 28 px tall, easy to tap
                "inline-flex min-h-7 items-center rounded px-2.5 font-medium capitalize outline-none focus-visible:ring-2 focus-visible:ring-ring",
                view === v ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      <div className="px-5 py-4">
        {legend && view === "chart" && <div className="mb-3">{legend}</div>}
        {view === "chart" ? chart : table}
        {footnote && <p className="mt-3 text-xs text-muted-foreground">{footnote}</p>}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------
// Pieces shared by the charts
// ---------------------------------------------------------------------

// Legend entry: a small square (same shape as the bars) + its name
export function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span aria-hidden className="size-2.5 rounded-[2px]" style={{ backgroundColor: color }} />
      {label}
    </span>
  );
}

// Tooltip box. Values lead (bold), names follow; each row keyed by a
// short stroke of its series colour.
export function ChartTooltip({
  title,
  rows,
  className,
}: {
  title: string;
  rows: { color?: string; value: string; label: string }[];
  className?: string;
}) {
  return (
    <div
      role="presentation"
      className={cn(
        "pointer-events-none absolute z-10 min-w-36 rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md",
        className
      )}
    >
      <p className="mb-1 font-medium text-muted-foreground">{title}</p>
      {rows.map((r, i) => (
        <p key={i} className="flex items-center gap-2 whitespace-nowrap">
          {r.color && <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ backgroundColor: r.color }} />}
          <span className="font-semibold tabular-nums text-foreground">{r.value}</span>
          <span className="text-muted-foreground">{r.label}</span>
        </p>
      ))}
    </div>
  );
}

// Plain table used by every chart's Table view
export function ChartTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            {head.map((h, i) => (
              <th key={h} scope="col" className={cn("py-1.5 pr-3 font-medium", i > 0 && "text-right")}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className="border-b last:border-0">
              {r.map((cell, ci) =>
                ci === 0 ? (
                  <th key={ci} scope="row" className="py-1.5 pr-3 text-left font-normal">{cell}</th>
                ) : (
                  <td key={ci} className="py-1.5 pr-3 text-right tabular-nums">{cell}</td>
                )
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
