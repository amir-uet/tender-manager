// =====================================================================
//  lib/dashboard.ts                                         Step 6.1
//  The numbers on the Dashboard, worked out from a list of tenders.
//  Plain functions (no database), so they are easy to test.
//
//  WHAT EACH NUMBER MEANS
//    Open         being worked on now (Identified → Under review)
//    Submitted    sent to the client, waiting for the result
//    Won / Lost   decided IN THE CHOSEN PERIOD (by outcome date)
//    Win rate     won ÷ (won + lost), same period
//    Pipeline     estimated value of everything still in play
//                 (open + submitted), per currency
//
//  CHART DATA (Step 6.2, bottom of this file)
//    stageCounts()      open bids per stage, Identified → Submitted
//    outcomesByMonth()  won / lost per month, last 12 months
//    valueByClient()    value in play per client, main currency
//
//  "Today" is always the company's date (NEXT_PUBLIC_APP_TIMEZONE).
// =====================================================================

import { APP_LOCALE } from "@/lib/config";
import { isOpenStatus, STATUS_LABELS, type TenderStatus } from "@/lib/tenders";

// ---------------------------------------------------------------------
// Period filter (applies to Won, Lost and Win rate)
// ---------------------------------------------------------------------
export type DashboardPeriod = "month" | "quarter" | "year" | "12m" | "all";

export const PERIODS: { key: DashboardPeriod; label: string }[] = [
  { key: "month", label: "This month" },
  { key: "quarter", label: "This quarter" },
  { key: "year", label: "This year" },
  { key: "12m", label: "Last 12 months" },
  { key: "all", label: "All time" },
];

export const DEFAULT_PERIOD: DashboardPeriod = "year";

export function isPeriod(value: unknown): value is DashboardPeriod {
  return PERIODS.some((p) => p.key === value);
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// First day of the period ("YYYY-MM-DD", null = no limit) and how to
// describe it under the numbers ("in 2026", "in Q4 2026", ...).
// `today` is the company's date as "YYYY-MM-DD".
export function periodRange(period: DashboardPeriod, today: string): { from: string | null; label: string } {
  const [y, m, d] = today.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  switch (period) {
    case "month":
      return { from: `${y}-${pad(m)}-01`, label: `in ${MONTHS[m - 1]} ${y}` };
    case "quarter": {
      const q = Math.floor((m - 1) / 3); // 0..3
      return { from: `${y}-${pad(q * 3 + 1)}-01`, label: `in Q${q + 1} ${y}` };
    }
    case "year":
      return { from: `${y}-01-01`, label: `in ${y}` };
    case "12m": {
      // Same day one year ago; 29 Feb becomes 28 Feb in a normal year
      const daysInThatMonth = new Date(Date.UTC(y - 1, m, 0)).getUTCDate();
      return { from: `${y - 1}-${pad(m)}-${pad(Math.min(d, daysInThatMonth))}`, label: "in the last 12 months" };
    }
    case "all":
      return { from: null, label: "all time" };
  }
}

// ---------------------------------------------------------------------
// The numbers
// ---------------------------------------------------------------------
export type DashTender = {
  id: string;
  status: TenderStatus;
  estimated_value: number | null;
  currency: string;
  submission_deadline: string | null; // ISO date-time
  outcome_date: string | null;        // "YYYY-MM-DD"
};

export type Money = { currency: string; value: number };

export type Kpis = {
  open: number;
  openDueSoon: number;   // open, deadline within 7 days or already passed
  submitted: number;
  won: number;
  wonValue: Money[];
  lost: number;
  decided: number;       // won + lost in the period
  winRate: number | null; // 0..1, null = nothing decided yet
  pipeline: Money[];     // open + submitted, per currency
  pipelineCount: number;
};

// Add up values per currency; the company's main currency first
function sumByCurrency(tenders: DashTender[], mainCurrency: string): Money[] {
  const totals = new Map<string, number>();
  for (const t of tenders) {
    if (t.estimated_value === null || t.estimated_value === undefined) continue;
    totals.set(t.currency, (totals.get(t.currency) ?? 0) + Number(t.estimated_value));
  }
  return [...totals]
    .map(([currency, value]) => ({ currency, value }))
    .sort((a, b) => (a.currency === mainCurrency ? -1 : b.currency === mainCurrency ? 1 : b.value - a.value));
}

export function computeKpis(
  tenders: DashTender[],
  opts: { from: string | null; now: Date; mainCurrency: string }
): Kpis {
  const soon = opts.now.getTime() + 7 * 24 * 3600 * 1000;
  const inPeriod = (t: DashTender) => !!t.outcome_date && (opts.from === null || t.outcome_date >= opts.from);

  const open = tenders.filter((t) => isOpenStatus(t.status));
  const submitted = tenders.filter((t) => t.status === "submitted");
  const won = tenders.filter((t) => t.status === "won" && inPeriod(t));
  const lost = tenders.filter((t) => t.status === "lost" && inPeriod(t));
  const decided = won.length + lost.length;

  return {
    open: open.length,
    openDueSoon: open.filter((t) => t.submission_deadline && new Date(t.submission_deadline).getTime() <= soon).length,
    submitted: submitted.length,
    won: won.length,
    wonValue: sumByCurrency(won, opts.mainCurrency),
    lost: lost.length,
    decided,
    winRate: decided === 0 ? null : won.length / decided,
    pipeline: sumByCurrency([...open, ...submitted], opts.mainCurrency),
    pipelineCount: open.length + submitted.length,
  };
}

// Open tenders whose deadline is within `days` days, or already passed
// (those first, as they need attention most), soonest first
export function upcomingDeadlines<T extends DashTender>(tenders: T[], now: Date, days = 14): T[] {
  const limit = now.getTime() + days * 24 * 3600 * 1000;
  return tenders
    .filter((t) => isOpenStatus(t.status) && t.submission_deadline && new Date(t.submission_deadline).getTime() <= limit)
    .sort((a, b) => new Date(a.submission_deadline!).getTime() - new Date(b.submission_deadline!).getTime());
}

// €1,240,000 → "€1.2M";  €48,500 → "€48.5K";  €900 → "€900"
export function formatCompactMoney(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat(APP_LOCALE, {
      style: "currency",
      currency,
      notation: "compact",
      minimumFractionDigits: 0, // "€45K", not "€45.0K"
      maximumFractionDigits: 1,
    }).format(value);
  } catch {
    return `${new Intl.NumberFormat(APP_LOCALE, { notation: "compact", maximumFractionDigits: 1 }).format(value)} ${currency}`;
  }
}

// 0.6667 → "67%"
export function formatPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}

// =====================================================================
//  CHART DATA                                                 Step 6.2
// =====================================================================

// ---------------------------------------------------------------------
// 1. Open bids by stage (a snapshot of right now)
// ---------------------------------------------------------------------
export const PIPELINE_STAGES: TenderStatus[] = ["identified", "qualifying", "in_progress", "under_review", "submitted"];

export type StageRow = { status: TenderStatus; label: string; count: number; value: Money[] };

export function stageCounts(tenders: DashTender[], mainCurrency: string): StageRow[] {
  return PIPELINE_STAGES.map((status) => {
    const inStage = tenders.filter((t) => t.status === status);
    return { status, label: STATUS_LABELS[status], count: inStage.length, value: sumByCurrency(inStage, mainCurrency) };
  });
}

// ---------------------------------------------------------------------
// 2. Won and lost per month, the last `months` months up to today's
//    month. `inPeriod` marks the months inside the chosen period, so
//    the chart can shade them.
// ---------------------------------------------------------------------
export type MonthRow = {
  key: string;       // "2026-10"
  short: string;     // "Oct"  (or "Jan 26" for January, so years are clear)
  long: string;      // "October 2026"
  won: number;
  lost: number;
  wonValue: number;  // main currency only (for the tooltip)
  inPeriod: boolean;
};

export function outcomesByMonth(
  tenders: DashTender[],
  opts: { today: string; from: string | null; mainCurrency: string; months?: number }
): MonthRow[] {
  const count = opts.months ?? 12;
  const [y, m] = opts.today.split("-").map(Number);
  const rows: MonthRow[] = [];
  for (let i = count - 1; i >= 0; i--) {
    // Month i months before today's month
    const total = y * 12 + (m - 1) - i;
    const yy = Math.floor(total / 12);
    const mm = (total % 12) + 1;
    const key = `${yy}-${String(mm).padStart(2, "0")}`;
    const monthName = MONTHS[mm - 1];
    rows.push({
      key,
      short: mm === 1 ? `Jan ${String(yy).slice(2)}` : monthName.slice(0, 3),
      long: `${monthName} ${yy}`,
      won: 0,
      lost: 0,
      wonValue: 0,
      // A month is "in the period" if it ends on/after the period start
      inPeriod: opts.from === null || key >= opts.from.slice(0, 7),
    });
  }
  const byKey = new Map(rows.map((r) => [r.key, r]));
  for (const t of tenders) {
    if (!t.outcome_date || (t.status !== "won" && t.status !== "lost")) continue;
    const row = byKey.get(t.outcome_date.slice(0, 7));
    if (!row) continue; // older than the window
    if (t.status === "won") {
      row.won++;
      if (t.currency === opts.mainCurrency && t.estimated_value !== null) row.wonValue += Number(t.estimated_value);
    } else {
      row.lost++;
    }
  }
  return rows;
}

// ---------------------------------------------------------------------
// 3. Value in play (open + submitted) per client, main currency only.
//    Top `top` clients; the rest are added up as "Other clients".
// ---------------------------------------------------------------------
export type ClientRow = { client: string; value: number; tenders: number; other?: boolean };

export function valueByClient(
  tenders: (DashTender & { client_name: string })[],
  opts: { mainCurrency: string; top?: number }
): { rows: ClientRow[]; leftOut: number } {
  const inPlay = tenders.filter((t) => isOpenStatus(t.status) || t.status === "submitted");
  const totals = new Map<string, ClientRow>();
  let leftOut = 0; // in play, but in another currency or without a value
  for (const t of inPlay) {
    if (t.currency !== opts.mainCurrency || t.estimated_value === null || t.estimated_value === undefined) {
      leftOut++;
      continue;
    }
    const name = t.client_name.trim() || "No client";
    const row = totals.get(name) ?? { client: name, value: 0, tenders: 0 };
    row.value += Number(t.estimated_value);
    row.tenders++;
    totals.set(name, row);
  }
  const sorted = [...totals.values()].sort((a, b) => b.value - a.value || a.client.localeCompare(b.client));
  const top = opts.top ?? 6;
  if (sorted.length <= top) return { rows: sorted, leftOut };
  // Keep `top - 1` named clients so "Other" fits in the same space
  const named = sorted.slice(0, top - 1);
  const rest = sorted.slice(top - 1);
  const other: ClientRow = {
    client: `${rest.length} other clients`,
    value: rest.reduce((s, r) => s + r.value, 0),
    tenders: rest.reduce((s, r) => s + r.tenders, 0),
    other: true,
  };
  return { rows: [...named, other], leftOut };
}

// ---------------------------------------------------------------------
// Axis helper: whole-number ticks from 0 that cover `max`
//   max 0 → [0, 1]   max 3 → [0,1,2,3]   max 9 → [0,3,6,9]
// ---------------------------------------------------------------------
export function countTicks(max: number): number[] {
  if (max <= 0) return [0, 1];
  if (max <= 4) return Array.from({ length: max + 1 }, (_, i) => i);
  const step = Math.ceil(max / 4);
  const ticks: number[] = [];
  for (let v = 0; v < max + step; v += step) ticks.push(v);
  return ticks;
}
