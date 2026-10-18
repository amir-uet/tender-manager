// =====================================================================
//  proxy.ts   (project ROOT, next to package.json)
//
//  Next.js 16 calls this file "proxy" (it replaced middleware.ts).
//  If your package.json shows Next.js 15.x instead:
//      - name this file  middleware.ts
//      - rename the exported function to  middleware
//
//  It simply hands every request to updateSession() in
//  lib/supabase/middleware.ts.
// =====================================================================

import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  // Run on every route EXCEPT static files and images (saves work)
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
