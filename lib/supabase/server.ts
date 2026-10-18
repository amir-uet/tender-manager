// =====================================================================
//  lib/supabase/server.ts
//  Supabase client for SERVER code (Server Components, Server Actions,
//  Route Handlers). It reads/writes the auth session from cookies so the
//  logged-in user is known on the server.
//
//  Usage (server code only, never in "use client" files):
//      import { createClient } from "@/lib/supabase/server";
//      const supabase = await createClient();   // note the await
//
//  Still uses the PUBLISHABLE key → RLS applies, user acts as themselves.
// =====================================================================

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createClient() {
  // cookies() is async in Next.js 15+
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        // Supabase asks for all cookies to find the session
        getAll() {
          return cookieStore.getAll();
        },
        // Supabase asks to write refreshed session cookies
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Server Components are not allowed to set cookies.
            // This is fine: the proxy (proxy.ts) refreshes the session
            // on every request, so nothing is lost.
          }
        },
      },
    }
  );
}
