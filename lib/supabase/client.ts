// =====================================================================
//  lib/supabase/client.ts
//  Supabase client for BROWSER code (Client Components, event handlers).
//
//  Use it in files marked "use client":
//      import { createClient } from "@/lib/supabase/client";
//      const supabase = createClient();
//
//  It uses the PUBLISHABLE key, which is safe to expose in the browser
//  because Row Level Security in the database controls what it can do.
// =====================================================================

import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  );
}
