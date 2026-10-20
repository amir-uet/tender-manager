// =====================================================================
//  app/api/export/tenders/pdf/route.ts                        Step 7.4
//    /api/export/tenders/pdf?view=all&q=...&owner=me
//    → tenders-all-2026-10-20.pdf
//
//  The Tenders list as a PDF (layout: lib/pdf/tender-list.tsx): the
//  SAME tab, search, filters and sort as on screen, loaded by the same
//  code as the Excel list (lib/tender-list-export.ts).
//  Opens in the browser's PDF viewer, ready to print or save.
//
//  Reads with the signed-in person's permissions (RLS).
//  Step 8.3: each download is recorded in the audit log.
// =====================================================================

import { NextResponse, type NextRequest } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { APP_TIMEZONE } from "@/lib/config";
import { companyNowText, companyToday } from "@/lib/excel";
import { loadTenderListExport } from "@/lib/tender-list-export";
import { renderTenderList } from "@/lib/pdf/tender-list";
import { pdfResponse } from "@/lib/pdf/shared";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs"; // react-pdf needs full Node.js

// A PDF is for reading and printing: 500 rows is ~25 pages. The Excel
// export has no such limit in practice (5,000).
const MAX_ROWS = 500;

export async function GET(request: NextRequest) {
  const me = await getCurrentProfile();
  if (!me || !me.is_active) return NextResponse.redirect(new URL("/login", request.url));

  const now = new Date();
  const supabase = await createClient();
  const list = await loadTenderListExport(supabase, request.nextUrl.searchParams, { meId: me.id, now, limit: MAX_ROWS });
  if ("error" in list) {
    console.error("tender list PDF failed:", list.error);
    return new NextResponse("The export failed. Go back and try again.", { status: 500 });
  }

  try {
    const bytes = await renderTenderList({
      list,
      exportedBy: me.full_name || me.email,
      exportedAt: `${companyNowText(now)} (${APP_TIMEZONE})`,
      now,
      maxRows: MAX_ROWS,
    });
    // Audit log (Step 8.3): who downloaded what
    await audit("export_downloaded", { actorId: me.id, details: { what: "tender_list_pdf", view: list.view, rows: list.tenders.length } });
    return pdfResponse(bytes, `tenders-${list.view}-${companyToday(now)}.pdf`);
  } catch (error) {
    console.error("tender list PDF failed:", error);
    return new NextResponse("The PDF couldn't be created. Go back and try again.", { status: 500 });
  }
}
