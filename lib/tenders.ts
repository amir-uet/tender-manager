// =====================================================================
//  lib/tenders.ts
//  Everything the app needs to know about tender statuses, list views
//  and money formatting. Shared by server and client code.
//
//  STEP 2.4 ADDS: status hints, lost reasons.
//
//  The status values must match the  tender_status  enum in the
//  database (0001_initial_schema.sql).
// =====================================================================

import { APP_LOCALE } from "@/lib/config";

export type TenderStatus =
  | "identified"
  | "qualifying"
  | "in_progress"
  | "under_review"
  | "submitted"
  | "won"
  | "lost"
  | "cancelled"
  | "no_bid";

// Workflow order (used for dropdowns and the status history)
export const STATUS_ORDER: TenderStatus[] = [
  "identified",
  "qualifying",
  "in_progress",
  "under_review",
  "submitted",
  "won",
  "lost",
  "cancelled",
  "no_bid",
];

export const STATUS_LABELS: Record<TenderStatus, string> = {
  identified: "Identified",
  qualifying: "Qualifying",
  in_progress: "In progress",
  under_review: "Under review",
  submitted: "Submitted",
  won: "Won",
  lost: "Lost",
  cancelled: "Cancelled",
  no_bid: "No bid",
};

// Still being worked on → the deadline matters
export const OPEN_STATUSES: TenderStatus[] = [
  "identified",
  "qualifying",
  "in_progress",
  "under_review",
];

export function isOpenStatus(status: TenderStatus): boolean {
  return OPEN_STATUSES.includes(status);
}

// ---------------------------------------------------------------------
// Status changes (Step 2.4)
// ---------------------------------------------------------------------

// Shown under each option in the "Change status" dialog
export const STATUS_HINTS: Record<TenderStatus, string> = {
  identified: "Spotted, not yet assessed.",
  qualifying: "Deciding whether to bid (go / no-go).",
  in_progress: "Preparing the bid.",
  under_review: "Bid ready, internal review before sending.",
  submitted: "Sent to the client. Needs a proposal document.",
  won: "Contract awarded to us.",
  lost: "Awarded to someone else.",
  cancelled: "The client cancelled the tender.",
  no_bid: "We decided not to bid.",
};

// Outcome needs a date for these
export const OUTCOME_STATUSES: TenderStatus[] = ["won", "lost"];

// Why a tender was lost (dropdown). Stored as the key; shown as the label.
// Used later by the dashboard to show the most common reasons.
export const LOST_REASONS = {
  price: "Price too high",
  technical: "Technical score",
  experience: "Experience or references",
  timing: "Delivery time",
  incumbent: "Incumbent kept the contract",
  scope: "Scope did not fit",
  other: "Other",
} as const;
export type LostReason = keyof typeof LOST_REASONS;

export function lostReasonLabel(reason: string | null): string | null {
  if (!reason) return null;
  return (LOST_REASONS as Record<string, string>)[reason] ?? reason;
}

// ---------------------------------------------------------------------
// List views (the tabs above the tender list)
// ---------------------------------------------------------------------
export type TenderView = "open" | "submitted" | "won" | "lost" | "all";

export const TENDER_VIEWS: { key: TenderView; label: string; statuses: TenderStatus[] | null }[] = [
  { key: "open", label: "Open", statuses: OPEN_STATUSES },
  { key: "submitted", label: "Submitted", statuses: ["submitted"] },
  { key: "won", label: "Won", statuses: ["won"] },
  { key: "lost", label: "Lost", statuses: ["lost"] },
  { key: "all", label: "All", statuses: null }, // includes cancelled / no bid
];

export function isTenderView(value: unknown): value is TenderView {
  return TENDER_VIEWS.some((v) => v.key === value);
}

// ---------------------------------------------------------------------
// Money: 120000 + "EUR" → "€120,000"
// ---------------------------------------------------------------------
export function formatMoney(value: number | null, currency: string): string | null {
  if (value === null || value === undefined) return null;
  try {
    return new Intl.NumberFormat(APP_LOCALE, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    // Unknown currency code: fall back to "120,000 XYZ"
    return `${new Intl.NumberFormat(APP_LOCALE).format(value)} ${currency}`;
  }
}

// ---------------------------------------------------------------------
// Search text from the URL → safe for a database filter
// Removes characters that have a meaning in PostgREST filters or LIKE
// patterns, and limits the length.
// ---------------------------------------------------------------------
export function cleanSearch(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[%_,()*\\"':]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}
