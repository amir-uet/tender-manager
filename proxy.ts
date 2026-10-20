// =====================================================================
//  proxy.ts   (project ROOT, next to package.json)
//
//  Next.js 16 calls this file "proxy" (it replaced middleware.ts).
//  If your package.json shows Next.js 15.x instead:
//      - name this file  middleware.ts
//      - rename the exported function to  middleware
//
//  For every request it:
//    1. hands it to updateSession() in lib/supabase/middleware.ts
//       (keeps the sign-in fresh, protects pages)
//    2. adds the security headers from lib/security-headers.ts
//       (Step 8.4) — to normal responses AND redirects
// =====================================================================

import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { applySecurityHeaders } from "@/lib/security-headers";

export async function proxy(request: NextRequest) {
  const response = await updateSession(request);
  return applySecurityHeaders(request, response);
}

export const config = {
  // Run on every route EXCEPT static files and images (saves work)
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
