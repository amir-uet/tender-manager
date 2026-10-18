// =====================================================================
//  lib/auth.ts      (SERVER ONLY — never import in "use client" files)
//
//  One place to answer "who is logged in, and what may they do?"
//
//  Use in any Server Component / Server Action:
//
//      const profile = await requireProfile();          // any active user
//      const profile = await requireRole(["admin"]);    // admins only
//      const profile = await requireRole(["admin", "manager"]);
//
//  These are the FRIENDLY guard (they send people to the right page).
//  The REAL guard is Row Level Security in the database: even if a page
//  forgot to check, Supabase would still refuse the data.
// =====================================================================

import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile, UserRole } from "@/lib/roles";

// ---------------------------------------------------------------------
// getCurrentProfile()
// Returns the logged-in user's profile row, or null.
//
// Wrapped in React cache(): the layout, the page and any component can
// all call it during ONE request and Supabase is only asked once.
//
// It also returns null for DEACTIVATED users, because the database's
// RLS policy hides all rows from them (my_role() is NULL when inactive).
// ---------------------------------------------------------------------
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();

  // getUser() verifies the session with Supabase (safe to trust)
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, is_active, avatar_url")
    .eq("id", user.id)
    .maybeSingle(); // null instead of an error when no row is visible

  return (data as Profile | null) ?? null;
});

// ---------------------------------------------------------------------
// requireProfile()
// For pages any active team member may open.
// No profile / deactivated → sign them out and show a message on /login.
// (Signing out has to happen in a Route Handler, which is allowed to
//  change cookies — see app/auth/signout/route.ts.)
// ---------------------------------------------------------------------
export async function requireProfile(): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_active) {
    redirect("/auth/signout?reason=inactive");
  }
  return profile;
}

// ---------------------------------------------------------------------
// requireRole(["admin", ...])
// For pages limited to certain roles. Wrong role → back to dashboard.
// ---------------------------------------------------------------------
export async function requireRole(allowed: UserRole[]): Promise<Profile> {
  const profile = await requireProfile();
  if (!allowed.includes(profile.role)) {
    redirect("/dashboard");
  }
  return profile;
}
