// =====================================================================
//  components/dashboard/outcome-chart.tsx                    Step 6.2
//  "Won and lost per month" — the last 12 months, two thin columns per
//  month: Won in brand green (the point of the chart), Lost in grey
//  (context). Months inside the period chosen at the top of the
//  Dashboard are lightly shaded, so the chart and the numbers above it
//  always tell the same story.
//
//  Hover or focus a month → tooltip with both numbers (and the won
//  value). On phones every other month name is hidden so they fit.
// =====================================================================
"use client";

import { useState } from "react";
import { cn } from "cn";
import { ChartTable, ChartTooltip } from "@/components/dashboard/chart-card";
import { CHART } from "@/components/dashboard/chart-colors";
import { countTicks, formatCompactMoney, type MonthRow } from "@/lib/dashboard";

const PLOT_HEIGHT = 160; // px, columns only (month names sit below)

export function OutcomeChart({ months, currency }: { months: MonthRow[]; currency: string }) {
  const [active, setActive] = useState<string | null>(null);
  const ticks = countTicks(Math.max(...months.map((m) => Math.max(m.won, m.lost)), 0));
  const top = ticks[ticks.length - 1];
  const shade = months.some((m) => !m.inPeriod); // only when the period is shorter than the chart

  return (
    <div className="flex gap-2">
      {/* Y axis: whole numbers, aligned with the gridlines */}
      <div aria-hidden className="relative w-5 shrink-0" style={{ height: PLOT_HEIGHT }}>
        {ticks.map((t) => (
          <span
            key={t}
            className="absolute right-0 translate-y-1/2 text-[11px] tabular-nums text-muted-foreground"
            style={{ bottom: `${(t / top) * 100}%` }}
          >
            {t}
          </span>
        ))}
      </div>

      <div className="min-w-0 flex-1">
        <div className="relative" style={{ height: PLOT_HEIGHT }}>
          {/* Hairline gridlines; the zero line slightly stronger */}
          {ticks.map((t) => (
            <span
              key={t}
              aria-hidden
              className="absolute inset-x-0 h-px"
              style={{ bottom: `${(t / top) * 100}%`, backgroundColor: t === 0 ? CHART.baseline : CHART.grid }}
            />
          ))}

          {/* One group per month */}
          <ol aria-label="Won and lost per month" className="absolute inset-0 flex">
            {months.map((m) => {
              const isActive = active === m.key;
              return (
                <li
                  key={m.key}
                  tabIndex={0}
                  aria-label={`${m.long}: ${m.won} won, ${m.lost} lost`}
                  onPointerEnter={() => setActive(m.key)}
                  onPointerLeave={() => setActive((a) => (a === m.key ? null : a))}
                  onFocus={() => setActive(m.key)}
                  onBlur={() => setActive((a) => (a === m.key ? null : a))}
                  // The whole month column is the hover target
                  className="relative flex flex-1 items-end justify-center gap-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  style={{ backgroundColor: shade && m.inPeriod ? CHART.band : undefined }}
                >
                  <Column value={m.won} top={top} color={CHART.series} dim={!!active && !isActive} />
                  <Column value={m.lost} top={top} color={CHART.muted} dim={!!active && !isActive} />

                  {isActive && (
                    <ChartTooltip
                      title={m.long}
                      rows={[
                        {
                          color: CHART.series,
                          value: String(m.won),
                          label: m.wonValue > 0 ? `won · ${formatCompactMoney(m.wonValue, currency)}` : "won",
                        },
                        { color: CHART.muted, value: String(m.lost), label: "lost" },
                      ]}
                      // Keep the box inside the card at both ends
                      className={cn(
                        "bottom-full mb-1",
                        months.indexOf(m) < 2 ? "left-0" : months.indexOf(m) > months.length - 3 ? "right-0" : "left-1/2 -translate-x-1/2"
                      )}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        {/* Month names under the columns */}
        <div aria-hidden className="mt-1.5 flex">
          {months.map((m, i) => (
            <span
              key={m.key}
              className={cn(
                "flex-1 text-center text-[11px] whitespace-nowrap tabular-nums text-muted-foreground",
                // On narrow screens show every other month (always the latest)
                (months.length - 1 - i) % 2 === 1 && "invisible sm:visible"
              )}
            >
              {m.short}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

// One thin column, rounded at the top (the value end), square at the base
function Column({ value, top, color, dim }: { value: number; top: number; color: string; dim: boolean }) {
  if (value === 0) return <span aria-hidden className="w-2.5 sm:w-3" />; // keeps the pair's spacing
  return (
    <span
      aria-hidden
      className={cn("w-2.5 rounded-t-[4px] transition-opacity sm:w-3", dim && "opacity-50")}
      style={{ height: `${(value / top) * 100}%`, backgroundColor: color }}
    />
  );
}

// Table view: the same numbers
export function OutcomeTable({ months, currency }: { months: MonthRow[]; currency: string }) {
  return (
    <ChartTable
      head={["Month", "Won", "Lost", "Won value"]}
      rows={[...months].reverse().map((m) => [m.long, m.won, m.lost, m.wonValue > 0 ? formatCompactMoney(m.wonValue, currency) : "–"])}
    />
  );
}
