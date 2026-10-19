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
//  "Today" is always the company's date (NEXT_PUBLIC_APP_TIMEZONE).
// =====================================================================

import { APP_LOCALE } from "@/lib/config";
import { isOpenStatus, type TenderStatus } from "@/lib/tenders";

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
