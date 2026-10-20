// =====================================================================
//  lib/safe-next.ts                                          Step 7.1
//  "Where to go after signing in" (the ?next=... address), made safe.
//
//  Why: a link like  /login?next=/\evil.example  looks like a page on
//  our site, but browsers read "\" as "/", so after signing in they'd
//  land on  //evil.example  — someone else's website (a phishing trick
//  called an "open redirect"). Tabs, line breaks and "/./" can be used
//  the same way. A simple "starts with /" check doesn't catch these.
//
//  How: let the browser's own URL rules resolve the address against a
//  dummy origin. If the result is still on that origin, it's one of our
//  pages; anything else falls back to a safe default.
// =====================================================================

// A made-up origin that can never be a real website (".invalid" is
// reserved for exactly this)
const OURS = "http://app.invalid";

/**
 * Returns a safe in-app path (with its ?query and #hash), or `fallback`.
 *
 *   safeNextPath("/tenders?view=won", "/dashboard")  → "/tenders?view=won"
 *   safeNextPath("/\\evil.example", "/dashboard")     → "/dashboard"
 *   safeNextPath("https://evil.example", "/dashboard") → "/dashboard"
 */
export function safeNextPath(next: string | null | undefined, fallback: string): string {
  // 1. Must look like a path on this site
  if (!next || !next.startsWith("/")) return fallback;

  // 2. Resolve it the way a browser would
  let url: URL;
  try {
    url = new URL(next, OURS);
  } catch {
    return fallback;
  }

  // 3. Still on our site? ("/\evil.example" and "/<tab>/evil.example"
  //    resolve to evil.example here, so they're rejected)
  if (url.origin !== OURS) return fallback;

  // 4. "/.//evil.example" resolves to the path "//evil.example", which a
  //    browser would treat as another website again → keep ONE slash
  const path = url.pathname.replace(/^\/{2,}/, "/");

  // 5. Downloads and API addresses aren't pages to land on (after login
  //    the person would stay looking at the sign-in form)
  if (path === "/api" || path.startsWith("/api/")) return fallback;

  return path + url.search + url.hash;
}
