// =====================================================================
//  app/api/export/tenders/route.ts                           Step 7.1
//    /api/export/tenders?view=all&q=...&owner=me&due=7d
//    → tenders-all-2026-10-20.xlsx
//
//  The Tenders list as an Excel file: SAME tab, search, filters and
//  sort as on screen. Reads with the signed-in person's permissions
//  (RLS), so everyone exports only what they can see.
//
//  Sheet 1 "Tenders": one row per tender, header frozen, filter arrows
//  Sheet 2 "About":   who exported it, when, and which filters applied
//
//  Step 7.4: the loading moved to lib/tender-list-export.ts, shared
//  with the PDF version of the list (same tenders, same order).
//  Step 8.3: each download is recorded in the audit log.
// =====================================================================

import { NextResponse, type NextRequest } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { APP_TIMEZONE } from "@/lib/config";
import { PRIORITY_LABELS } from "@/lib/tender-input";
import { lostReasonLabel, STATUS_LABELS } from "@/lib/tenders";
import { loadTenderListExport } from "@/lib/tender-list-export";
import { audit } from "@/lib/audit";
import { aboutSheet, buildWorkbook, companyNowText, companyToday, dateOnly, dateTime, header, money, text, xlsxResponse, type Cell } from "@/lib/excel";

export const dynamic = "force-dynamic";

// Plenty for ~60 tenders a year; keeps a runaway export bounded
const MAX_ROWS = 5000;

export async function GET(request: NextRequest) {
  const me = await getCurrentProfile();
  if (!me || !me.is_active) return NextResponse.redirect(new URL("/login", request.url));

  const now = new Date();
  const supabase = await createClient();
  const list = await loadTenderListExport(supabase, request.nextUrl.searchParams, { meId: me.id, now, limit: MAX_ROWS });
  if ("error" in list) {
    console.error("tender export failed:", list.error);
    return new NextResponse("The export failed. Go back and try again.", { status: 500 });
  }
  const { view, viewLabel, q, filterLabels, tenders } = list;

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
  const bytes = await buildWorkbook([
    {
      name: "Tenders",
      landscape: true, // 15 columns print better sideways
      rows,
      widths: [14, 40, 28, 13, 10, 16, 20, 18, 16, 9, 13, 20, 18, 18, 60],
    },
    aboutSheet("Tender Manager — tender list", [
      ["Exported by", `${me.full_name || me.email} (${me.email})`],
      ["Exported at", `${companyNowText(now)} (${APP_TIMEZONE})`],
      ["Tab", viewLabel],
      ["Search", q ? `“${q}”` : "—"],
      ["Filters", filterLabels.length ? filterLabels.join(" · ") : "None"],
      ["Tenders", String(tenders.length)],
      ["Notes", `Dates and times are in the company time zone (${APP_TIMEZONE}). Each value is in its tender's own currency (see the Currency column). Archived tenders are not included.`],
    ]),
  ]);

  // Audit log (Step 8.3): who downloaded what
  await audit("export_downloaded", { actorId: me.id, details: { what: "tender_list_excel", view, rows: tenders.length } });
  return xlsxResponse(bytes, `tenders-${view}-${companyToday(now)}.xlsx`);
}
