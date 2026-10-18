// =====================================================================
//  app/auth/signout/route.ts        URL:  /auth/signout?reason=inactive
//
//  Signs the user out and sends them to /login.
//
//  Why a Route Handler? Layouts and pages are not allowed to change
//  cookies, so when the app layout finds a deactivated user it redirects
//  here, and this handler (which IS allowed) clears the session cookie.
//  Without it, a deactivated user would bounce between /login and
//  /dashboard forever.
//
//  /auth is listed as a public path in lib/supabase/middleware.ts, so
//  the proxy lets this request through.
// =====================================================================

import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  const loginUrl = new URL("/login", request.url);

  // Pass a known reason on to the login page (it shows a message)
  if (request.nextUrl.searchParams.get("reason") === "inactive") {
    loginUrl.searchParams.set("error", "inactive");
  }

  return NextResponse.redirect(loginUrl);
}
