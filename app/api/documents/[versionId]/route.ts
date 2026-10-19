// =====================================================================
//  app/api/documents/[versionId]/route.ts
//    /api/documents/<version id>            → download the file
//    /api/documents/<version id>?view=1     → open it in the browser
//
//  Files are in a PRIVATE bucket, so there are no permanent public
//  links. This route checks you're signed in (the proxy already
//  requires it), looks the file up with YOUR permissions (RLS), and
//  sends you to a signed link that stops working after 60 seconds.
//  Sharing a document link with someone outside the team therefore
//  never exposes the file.
// =====================================================================

import { NextResponse, type NextRequest } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DOCUMENTS_BUCKET } from "@/lib/documents";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ versionId: string }> }) {
  const me = await getCurrentProfile();
  if (!me || !me.is_active) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const { versionId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(versionId)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const supabase = await createClient();
  const { data: version } = await supabase
    .from("document_versions")
    .select("storage_path, file_name")
    .eq("id", versionId)
    .maybeSingle();
  if (!version) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const view = request.nextUrl.searchParams.get("view") === "1";
  const { data, error } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    // download: <name> makes the browser save it under the original name
    .createSignedUrl(version.storage_path, 60, view ? undefined : { download: version.file_name });

  if (error || !data?.signedUrl) {
    console.error("signed URL failed:", error?.message);
    return NextResponse.json({ error: "The file could not be opened" }, { status: 500 });
  }

  return NextResponse.redirect(data.signedUrl);
}
