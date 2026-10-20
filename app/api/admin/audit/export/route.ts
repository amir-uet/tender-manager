// =====================================================================
//  app/api/admin/audit/export/route.ts                        Step 8.3
//    /api/admin/audit/export?category=signins&person=<id>
//    → audit-log-2026-10-21.xlsx
//
//  The audit log as an Excel file, for auditors or a GDPR request:
//  the SAME tab and person filter as on the page (lib/audit-data.ts),
//  up to 5,000 entries, newest first. Admins only — checked here and by
//  Row Level Security. The download itself is recorded in the log too.
//
//  Excel (not CSV), like the app's other exports: dates are real dates,
//  and nothing in a cell can run as a formula.
// =====================================================================

import { NextResponse, type NextRequest } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { APP_TIMEZONE } from "@/lib/config";
import { audit } from "@/lib/audit";
import { loadAuditEvents, parseAuditFilters } from "@/lib/audit-data";
import { AUDIT_CATEGORIES, auditWhat, auditWho, categoryOf, isAuditCategory } from "@/lib/audit-labels";
import { aboutSheet, buildWorkbook, companyNowText, companyToday, dateTime, header, text, xlsxResponse, type Cell } from "@/lib/excel";

export const dynamic = "force-dynamic";

const MAX_ROWS = 5000;

export async function GET(request: NextRequest) {
  const me = await getCurrentProfile();
  if (!me || !me.is_active) return NextResponse.redirect(new URL("/login", request.url));
  if (me.role !== "admin") return new NextResponse("Admins only.", { status: 403 });

  const filters = parseAuditFilters(Object.fromEntries(request.nextUrl.searchParams), isAuditCategory);
  const supabase = await createClient();
  const { rows, hasMore, error } = await loadAuditEvents(supabase, { ...filters, before: null }, MAX_ROWS);
  if (error) {
    console.error("audit export failed:", error);
    return new NextResponse("The export failed. Try again.", { status: 500 });
  }

  const categoryLabel = (action: string) => AUDIT_CATEGORIES.find((c) => c.key === categoryOf(action))?.label ?? "";
  const sheetRows: Cell[][] = [
    ["When", "Who", "What", "Kind", "Code"].map(header),
    ...rows.map((r): Cell[] => {
      const event = { action: r.action, details: r.details, actorId: r.actorId, subjectUserId: r.subjectUserId };
      return [
        dateTime(r.at),
        text(auditWho(event, r.actor)),
        text(auditWhat(event, r.subject)),
        text(categoryLabel(r.action)),
        text(r.action), // the raw code, handy for filtering
      ];
    }),
  ];

  const now = new Date();
  const personName = filters.person ? (rows.find((r) => r.actorId === filters.person)?.actor ?? rows.find((r) => r.subjectUserId === filters.person)?.subject ?? "one person") : null;
  const bytes = await buildWorkbook([
    { name: "Audit log", rows: sheetRows, widths: [18, 24, 70, 16, 24] },
    aboutSheet("Tender Manager — audit log", [
      ["Exported by", `${me.full_name || me.email} (${me.email})`],
      ["Exported at", `${companyNowText(now)} (${APP_TIMEZONE})`],
      ["Kind", filters.category ? (AUDIT_CATEGORIES.find((c) => c.key === filters.category)?.label ?? "All") : "All"],
      ["Person", personName ?? "Everyone"],
      ["Entries", `${rows.length}${hasMore ? ` (the latest ${MAX_ROWS}; older ones not included)` : ""}`],
      ["Notes", `Newest first. Times are in the company time zone (${APP_TIMEZONE}). Entries are kept for 2 years. "Outside the app" = a change made directly in the database.`],
    ]),
  ]);

  await audit("export_downloaded", { actorId: me.id, subjectUserId: filters.person, details: { what: "audit_log_excel", rows: rows.length } });
  return xlsxResponse(bytes, `audit-log-${companyToday(now)}.xlsx`);
}
