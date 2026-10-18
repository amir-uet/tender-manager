// =====================================================================
//  lib/supabase/admin.ts          *** SERVER ONLY — KEEP SECRET ***
//
//  A Supabase client that uses the SECRET key. It skips Row Level
//  Security and can call admin-only APIs such as "invite a user".
//
//  Rules:
//    - Only import this in Server Actions / Route Handlers / Server
//      Components, and only AFTER checking the caller is an admin.
//    - The key lives in SUPABASE_SECRET_KEY (no NEXT_PUBLIC_ prefix),
//      so Next.js never sends it to the browser.
//    - The "server-only" import below makes the build FAIL if a client
//      component ever imports this file by mistake.
// =====================================================================

import "server-only";
import { createClient } from "@supabase/supabase-js";

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!url || !secretKey) {
    throw new Error(
      "SUPABASE_SECRET_KEY is missing. Add it to .env.local and to Vercel → Settings → Environment Variables."
    );
  }

  return createClient(url, secretKey, {
    auth: {
      // A server-side admin client has no user session to keep
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

// True when the secret key is configured (used to show a setup hint
// instead of crashing if it hasn't been added yet)
export function hasAdminKey(): boolean {
  return Boolean(process.env.SUPABASE_SECRET_KEY);
}
