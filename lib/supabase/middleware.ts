// =====================================================================
//  lib/supabase/middleware.ts
//  Runs on EVERY request (called from proxy.ts / middleware.ts).
//
//  Two jobs:
//    1. Refresh the Supabase session cookie if it is about to expire,
//       so users are not randomly logged out.
//    2. Route protection:   (STEP 3.4: /api/cron added to public paths;
//                            STEP 8.5: /privacy added)
//         - not logged in  → send to /login?next=<page + its ?query>
//                            (Step 7.1: the ?query is kept now)
//         - logged in on /login → send to /dashboard
// =====================================================================

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Pages that can be visited WITHOUT being logged in.
// "/api/cron" (Step 3.4): Vercel's daily scheduler isn't a signed-in
// user. That route checks its own secret (CRON_SECRET) or admin login.
// "/privacy" (Step 8.5): the privacy notice, linked from the sign-in
// page, must be readable before signing in.
const PUBLIC_PATHS = ["/login", "/reset-password", "/auth", "/api/cron", "/privacy"];

export async function updateSession(request: NextRequest) {
  // Start with a "pass-through" response; we may swap it below
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          // Write cookies onto the incoming request (for this render)...
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          // ...and onto the outgoing response (for the browser)
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // IMPORTANT: getUser() (not getSession()) — it validates the token with
  // Supabase instead of trusting the cookie, so it cannot be spoofed.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path.startsWith(p));

  // 1) Not logged in and trying to reach a protected page → /login
  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    // Remember where they wanted to go, INCLUDING its ?query (tab,
    // filters, ?tab=comments in email links), so we can return them
    // there after login. The page's own query is cleared from /login
    // itself; it only travels inside "next".            (fixed in Step 7.1)
    url.search = "";
    url.searchParams.set("next", path + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  // 2) Already logged in but visiting /login → /dashboard
  if (user && path.startsWith("/login")) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // Must return THIS response object so refreshed cookies reach the browser
  return supabaseResponse;
}
