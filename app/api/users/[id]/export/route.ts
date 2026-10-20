// =====================================================================
//  app/api/users/[id]/export/route.ts                         Step 8.1
//    /api/users/<user id>/export  →  personal-data-sara-khan-2026-10-21.json
//
//  GDPR right of access / portability (Articles 15 and 20): everything
//  the app holds about one person, as a readable JSON file.
//
//  Who may download it:
//    • admins — anyone's data (Users page → ⋯ → Download personal data)
//    • everyone — their OWN data (Profile → Download my data)
//  Checked here AND again inside the database function
//  export_user_data() (supabase/migrations/0002_gdpr.sql).
//
//  The login account details (sign-up and last sign-in dates) come from
//  Supabase Auth with the secret key — only after the check above.
//  Step 8.3: each download is recorded in the audit log.
// =====================================================================

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminKey } from "@/lib/supabase/admin";
import { todayIso } from "@/lib/dates";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

// Order of the sections in the file (the database returns them A–Z)
const SECTION_ORDER = [
  "exported_at", "about", "profile", "login_account",
  "tender_memberships", "tenders_owned", "tenders_created", "status_changes_made",
  "tasks_assigned", "tasks_created", "documents_uploaded",
  "comments_written", "mentioned_in_comments",
  "activity", "notifications", "saved_filters", "reminder_emails",
];

export async function GET(request: NextRequest, { params }: Params) {
  const me = await getCurrentProfile();
  if (!me || !me.is_active) return NextResponse.redirect(new URL("/login", request.url));

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
    return new NextResponse("Not found.", { status: 404 });
  }
  // Admins: anyone. Everyone else: only themselves.
  if (me.role !== "admin" && me.id !== id) {
    return new NextResponse("You can only download your own data.", { status: 403 });
  }

  // 1. Everything in the app's database (the function checks again)
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("export_user_data", { p_user_id: id });
  if (error) {
    console.error("export_user_data failed:", error.message);
    return new NextResponse("The export failed. Try again.", { status: error.code === "42501" ? 403 : 500 });
  }
  const exported = (data ?? {}) as Record<string, unknown> & { profile?: { full_name?: string } | null };
  if (!exported.profile) {
    return new NextResponse("That person doesn't exist.", { status: 404 });
  }

  // 2. The login account (Supabase Auth): dates only, never passwords
  if (hasAdminKey()) {
    try {
      const { data: auth } = await createAdminClient().auth.admin.getUserById(id);
      if (auth?.user) {
        exported.login_account = {
          email: auth.user.email ?? null,
          signed_up_at: auth.user.created_at ?? null,
          email_confirmed_at: auth.user.email_confirmed_at ?? null,
          last_sign_in_at: auth.user.last_sign_in_at ?? null,
        };
      }
    } catch (e) {
      console.error("getUserById failed:", e); // the rest of the export still goes out
    }
  }

  // Readable order, then any section not in the list (future additions)
  const ordered: Record<string, unknown> = {};
  for (const key of SECTION_ORDER) if (key in exported) ordered[key] = exported[key];
  for (const key of Object.keys(exported)) if (!(key in ordered)) ordered[key] = exported[key];

  // Who downloaded whose data — the audit log (Step 8.3)
  await audit("personal_data_exported", { actorId: me.id, subjectUserId: id });

  // "Sara Khan" → "sara-khan" (letters and digits only, for the file name)
  const slug =
    (exported.profile.full_name ?? "")
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "user";

  return new Response(JSON.stringify(ordered, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="personal-data-${slug}-${todayIso()}.json"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
