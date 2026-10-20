// =====================================================================
//  app/api/export/tenders/route.ts                           Step 7.1
//    /api/export/tenders?view=all&q=...&owner=me&due=7d
//    → tenders-all-2026-10-20.xlsx
//
//  The Tenders list as an Excel file: SAME tab, search, filters and
//  sort as on screen (shared query, lib/tender-query.ts). Reads with
//  the signed-in person's permissions (RLS), so everyone exports only
//  what they can see.
//
//  Sheet 1 "Tenders": one row per tender, header frozen, filter arrows
//  Sheet 2 "About":   who exported it, when, and which filters applied
// =====================================================================

import { NextResponse, type NextRequest } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { APP_TIMEZONE } from "@/lib/config";
import { PRIORITY_LABELS } from "@/lib/tender-input";
import { cleanSearch, isTenderView, lostReasonLabel, STATUS_LABELS, TENDER_VIEWS, type TenderStatus, type TenderView } from "@/lib/tenders";
import { filterChips, parseFilters } from "@/lib/tender-filters";
import { tenderListQuery } from "@/lib/tender-query";
import { aboutSheet, buildWorkbook, companyNowText, companyToday, dateOnly, dateTime, header, money, text, xlsxResponse, type Cell } from "@/lib/excel";

export const dynamic = "force-dynamic";

// Plenty for ~60 tenders a year; keeps a runaway export bounded
const MAX_ROWS = 5000;

const COLUMNS = `reference_no, title, client_name, status, priority, category, estimated_value, currency,
  submission_deadline, outcome_date, outcome_reason, created_at, updated_at, description,
  owner:profiles!tenders_owner_id_fkey(full_name, email)`;

type Row = {
  reference_no: string;
  title: string;
  client_name: string;
  status: TenderStatus;
  priority: keyof typeof PRIORITY_LABELS;
  category: string | null;
  estimated_value: number | null;
  currency: string;
  submission_deadline: string | null;
  outcome_date: string | null;
  outcome_reason: string | null;
  created_at: string;
  updated_at: string;
  description: string | null;
  owner: { full_name: string; email: string } | null;
};

export async function GET(request: NextRequest) {
  const me = await getCurrentProfile();
  if (!me || !me.is_active) return NextResponse.redirect(new URL("/login", request.url));

  // Same parameters as the Tenders page
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const view: TenderView = isTenderView(params.view) ? params.view : "open";
  const q = cleanSearch(params.q);
  const filters = parseFilters(params);
  const now = new Date();

  const supabase = await createClient();
  const [{ data, error }, { data: ownerRow }] = await Promise.all([
    tenderListQuery(supabase, COLUMNS, { view, q, filters, meId: me.id, now }).limit(MAX_ROWS),
    // The filtered owner's name, for the "About" sheet
    filters.owner && filters.owner !== "me"
      ? supabase.from("profiles").select("full_name, email").eq("id", filters.owner).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (error) {
    console.error("tender export failed:", error.message);
    return new NextResponse("The export failed. Go back and try again.", { status: 500 });
  }
  const tenders = (data ?? []) as unknown as Row[];

  // ---- Sheet 1: the tenders ----
  const headings = [
    "Reference", "Title", "Client", "Status", "Priority", "Category", "Owner", "Deadline",
    "Estimated value", "Currency", "Result date", "Lost reason", "Created", "Last updated", "Description",
  ];
  const rows: Cell[][] = [
    headings.map(header),
    ...tenders.map((t): Cell[] => [
      text(t.reference_no),
      text(t.title),
      text(t.client_name),
      text(STATUS_LABELS[t.status] ?? t.status),
      text(PRIORITY_LABELS[t.priority] ?? t.priority),
      text(t.category),
      text(t.owner ? t.owner.full_name || t.owner.email : null),
      dateTime(t.submission_deadline),
      money(t.estimated_value),
      text(t.currency),
      dateOnly(t.outcome_date),
      text(t.status === "lost" ? lostReasonLabel(t.outcome_reason) : null),
      dateTime(t.created_at),
      dateTime(t.updated_at),
      text(t.description),
    ]),
  ];

  // ---- Sheet 2: about this export ----
  const ownerName = () => {
    const o = ownerRow as { full_name: string; email: string } | null;
    return o ? o.full_name || o.email : "someone";
  };
  const chips = filterChips(view, q, filters, ownerName).map((c) => c.label);
  const viewLabel = TENDER_VIEWS.find((v) => v.key === view)?.label ?? "Open";

  const bytes = await buildWorkbook([
    {
      name: "Tenders",
      landscape: true, // Step 7.2: 15 columns print better sideways
      rows,
      widths: [14, 40, 28, 13, 10, 16, 20, 18, 16, 9, 13, 20, 18, 18, 60],
    },
    aboutSheet("Tender Manager — tender list", [
      ["Exported by", `${me.full_name || me.email} (${me.email})`],
      ["Exported at", `${companyNowText(now)} (${APP_TIMEZONE})`],
      ["Tab", viewLabel],
      ["Search", q ? `“${q}”` : "—"],
      ["Filters", chips.length ? chips.join(" · ") : "None"],
      ["Tenders", String(tenders.length)],
      ["Notes", `Dates and times are in the company time zone (${APP_TIMEZONE}). Each value is in its tender's own currency (see the Currency column). Archived tenders are not included.`],
    ]),
  ]);

  return xlsxResponse(bytes, `tenders-${view}-${companyToday(now)}.xlsx`);
}
