// =====================================================================
//  app/api/export/tenders/[id]/pdf/route.ts                   Step 7.3
//    /api/export/tenders/<tender id>/pdf  →  TND-2026-001-2026-10-20.pdf
//
//  The one-tender PDF summary (layout: lib/pdf/tender-summary.tsx).
//  Opens in the browser's PDF viewer, ready to print or save.
//
//  Same data and permissions as the Excel pack (Step 7.2): reads with
//  the signed-in person's permissions (RLS), viewers included;
//  archived or unknown tenders → 404.
//  Step 8.3: each download is recorded in the audit log.
// =====================================================================

import { NextResponse, type NextRequest } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { APP_TIMEZONE } from "@/lib/config";
import { todayIso } from "@/lib/dates";
import { companyNowText, companyToday } from "@/lib/excel";
import { loadTenderPack } from "@/lib/tender-pack-data";
import { pdfResponse, renderTenderSummary } from "@/lib/pdf/tender-summary";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";
// react-pdf needs the full Node.js runtime (not the Edge runtime)
export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Params) {
  const me = await getCurrentProfile();
  if (!me || !me.is_active) return NextResponse.redirect(new URL("/login", request.url));

  const { id } = await params;
  const supabase = await createClient();
  const pack = await loadTenderPack(supabase, id);
  if (!pack) return new NextResponse("Tender not found.", { status: 404 });

  const now = new Date();
  try {
    const bytes = await renderTenderSummary({
      pack,
      exportedBy: me.full_name || me.email,
      exportedAt: `${companyNowText(now)} (${APP_TIMEZONE})`,
      today: todayIso(now),
      now,
    });
    // Audit log (Step 8.3): who downloaded what
    await audit("export_downloaded", { actorId: me.id, details: { what: "tender_summary_pdf", reference: pack.tender.reference_no } });
    return pdfResponse(bytes, `${pack.tender.reference_no}-${companyToday(now)}.pdf`);
  } catch (error) {
    console.error("tender PDF failed:", error);
    return new NextResponse("The PDF couldn't be created. Go back and try again.", { status: 500 });
  }
}
