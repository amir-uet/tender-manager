// =====================================================================
//  lib/security-headers.ts                                    Step 8.4
//  Security headers added to every page (called from proxy.ts).
//  They tell the browser to refuse things this app never does, so an
//  attacker can't make it do them either:
//
//  Content-Security-Policy (CSP)
//    default-src 'self'       load things only from this site...
//    connect-src … supabase   ...and talk only to this site and YOUR
//                             Supabase project (data can't be sent to
//                             any other server, even by injected code)
//    script-src 'self' …      scripts only from this site — never from
//                             another domain
//    frame-ancestors 'none'   other sites can't show the app in a frame
//                             (stops "clickjacking")
//    object-src 'none'        no Flash/Java-style plugins
//    base-uri / form-action   links and forms can't be redirected away
//  ('unsafe-inline' is allowed for scripts and styles because Next.js
//  and the charts use small inline ones; a stricter "nonce" policy is
//  possible later but needs every page rendered per request.)
//
//  Plus:
//    X-Frame-Options: DENY              (older browsers: no framing)
//    X-Content-Type-Options: nosniff    (files are what they say they are)
//    Referrer-Policy: same-origin       (tender links aren't leaked to
//                                        other websites)
//    Permissions-Policy                 (no camera, microphone, location…)
//    Cross-Origin-Opener-Policy         (other tabs can't reach this one)
//    Strict-Transport-Security          (HTTPS only, in production)
//
//  Not applied to /api/… downloads (PDF, Excel, JSON): the browser's PDF
//  viewer can refuse to open a file sent with a page CSP. Those
//  responses set their own nosniff + no-store headers.
// =====================================================================

import type { NextRequest, NextResponse } from "next/server";

const isDev = process.env.NODE_ENV === "development";

// Your Supabase project, e.g. https://abcd.supabase.co (+ its websocket)
function supabaseOrigins(): string[] {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    return [url.origin, `${url.protocol === "https:" ? "wss:" : "ws:"}//${url.host}`];
  } catch {
    return [];
  }
}

export function contentSecurityPolicy(): string {
  const directives: string[] = [
    "default-src 'self'",
    // 'unsafe-eval' only while developing (React's debug tools need it)
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    // ws: in development = Next.js live reload
    `connect-src 'self' ${supabaseOrigins().join(" ")}${isDev ? " ws:" : ""}`,
    "frame-src 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];
  if (!isDev) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

export function applySecurityHeaders(request: NextRequest, response: NextResponse): NextResponse {
  const h = response.headers;
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "same-origin");
  h.set("X-Frame-Options", "DENY");
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()");
  if (!isDev) h.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");

  // Pages only (not /api downloads — see the note at the top)
  if (!request.nextUrl.pathname.startsWith("/api/")) {
    h.set("Content-Security-Policy", contentSecurityPolicy());
  }
  return response;
}
