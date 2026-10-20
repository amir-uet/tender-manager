// =====================================================================
//  components/dashboard/dashboard-charts.tsx                 Step 6.2
//  The three charts on the Dashboard, each in a card with a Chart /
//  Table switch:
//    OutcomeCard  Won and lost per month (last 12 months)
//    StageCard    Open bids by stage (right now)
//    ClientCard   Value in play by client (main currency)
//  All follow the Owner filter at the top of the Dashboard; the Period
//  filter is shown as shading on the month chart.
// =====================================================================

import { BarRows } from "@/components/dashboard/bar-rows";
import { ChartCard, ChartTable, LegendItem } from "@/components/dashboard/chart-card";
import { CHART } from "@/components/dashboard/chart-colors";
import { OutcomeChart, OutcomeTable } from "@/components/dashboard/outcome-chart";
import { formatCompactMoney, type ClientRow, type Money, type MonthRow, type StageRow } from "@/lib/dashboard";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const moneyText = (value: Money[]) => (value.length ? value.map((m) => formatCompactMoney(m.value, m.currency)).join(" + ") : "–");

// ---------------------------------------------------------------------
// Won and lost per month
// ---------------------------------------------------------------------
export function OutcomeCard({
  months,
  currency,
  periodLabel,
  otherCurrencyWins,
  className,
}: {
  months: MonthRow[];
  currency: string;
  periodLabel: string;        // "This quarter"
  otherCurrencyWins: boolean; // won tenders in other currencies (not in the values)
  className?: string;
}) {
  const shaded = months.some((m) => !m.inPeriod);
  const empty = months.every((m) => m.won === 0 && m.lost === 0);

  return (
    <ChartCard
      className={className}
      title="Won and lost per month"
      description="Last 12 months, by result date"
      legend={
        !empty && (
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <LegendItem color={CHART.series} label="Won" />
            <LegendItem color={CHART.muted} label="Lost" />
            {shaded && (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <span aria-hidden className="size-2.5 rounded-[2px] border" style={{ backgroundColor: CHART.band }} />
                Shaded: {periodLabel.toLowerCase()}
              </span>
            )}
          </div>
        )
      }
      footnote={!empty && otherCurrencyWins ? `Won values in ${currency} only.` : undefined}
      chart={
        empty ? (
          <p className="py-10 text-center text-sm text-muted-foreground">No tenders won or lost in the last 12 months.</p>
        ) : (
          <OutcomeChart months={months} currency={currency} />
        )
      }
      table={<OutcomeTable months={months} currency={currency} />}
    />
  );
}

// ---------------------------------------------------------------------
// Open bids by stage
// ---------------------------------------------------------------------
export function StageCard({ stages, className }: { stages: StageRow[]; className?: string }) {
  const empty = stages.every((s) => s.count === 0);
  return (
    <ChartCard
      className={className}
      title="Open bids by stage"
      description="Right now, from first look to submitted"
      chart={
        empty ? (
          <p className="py-10 text-center text-sm text-muted-foreground">No open bids right now.</p>
        ) : (
          <BarRows
            label="Open bids by stage"
            rows={stages.map((s, i) => ({
              key: s.status,
              label: s.label,
              value: s.count,
              display: String(s.count),
              color: CHART.stages[i],
              ariaLabel: `${s.label}: ${plural(s.count, "tender", "tenders")}, ${moneyText(s.value)}`,
              tooltip: {
                title: s.label,
                rows: [
                  { value: String(s.count), label: s.count === 1 ? "tender" : "tenders" },
                  { value: moneyText(s.value), label: "estimated value" },
                ],
              },
            }))}
          />
        )
      }
      table={<ChartTable head={["Stage", "Tenders", "Value"]} rows={stages.map((s) => [s.label, s.count, moneyText(s.value)])} />}
    />
  );
}

// ---------------------------------------------------------------------
// Value in play by client
// ---------------------------------------------------------------------
export function ClientCard({
  clients,
  leftOut,
  currency,
  className,
}: {
  clients: ClientRow[];
  leftOut: number; // tenders in play in another currency or without a value
  currency: string;
  className?: string;
}) {
  return (
    <ChartCard
      className={className}
      title="Value in play by client"
      description={`Open and submitted tenders, in ${currency}`}
      footnote={
        leftOut > 0
          ? `${plural(leftOut, "tender", "tenders")} in another currency or without a value ${leftOut === 1 ? "is" : "are"} not included.`
          : undefined
      }
      chart={
        clients.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">No tenders in play with a value in {currency}.</p>
        ) : (
          <BarRows
            label="Value in play by client"
            valueSize="money"
            layout="stacked"
            rows={clients.map((c) => ({
              key: c.client,
              label: c.client,
              value: c.value,
              display: formatCompactMoney(c.value, currency),
              // One series → one colour; the folded "other clients" row is grey
              color: c.other ? CHART.muted : CHART.series,
              muted: c.other,
              ariaLabel: `${c.client}: ${formatCompactMoney(c.value, currency)} in ${plural(c.tenders, "tender", "tenders")}`,
              tooltip: {
                title: c.client,
                rows: [
                  { value: formatCompactMoney(c.value, currency), label: "estimated value" },
                  { value: String(c.tenders), label: c.tenders === 1 ? "tender" : "tenders" },
                ],
              },
            }))}
          />
        )
      }
      table={
        <ChartTable
          head={["Client", "Tenders", "Value"]}
          rows={clients.map((c) => [c.client, c.tenders, formatCompactMoney(c.value, currency)])}
        />
      }
    />
  );
}
