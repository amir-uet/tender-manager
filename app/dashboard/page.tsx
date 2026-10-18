// =====================================================================
//  app/dashboard/page.tsx
//  TEMPORARY placeholder so we can prove login works end-to-end.
//  It shows who is logged in (from the profiles table) and a Sign out
//  button. The real dashboard replaces this in a later milestone.
// =====================================================================

import { createClient } from "@/lib/supabase/server";
import { logout } from "@/app/(auth)/login/actions";
import { Button } from "@/components/ui/button";

export default async function DashboardPage() {
  const supabase = await createClient();

  // Who is logged in? (proxy.ts already guarantees someone is)
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Their profile row: name + role (RLS lets every logged-in user read profiles)
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user!.id)
    .single();

  return (
    <main className="mx-auto max-w-2xl p-8 space-y-4">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <p>
        Signed in as <strong>{profile?.full_name || user?.email}</strong>{" "}
        ({profile?.role ?? "no profile found"})
      </p>

      {/* A form with a server action = a logout button with no client JS */}
      <form action={logout}>
        <Button type="submit" variant="outline">
          Sign out
        </Button>
      </form>
    </main>
  );
}
