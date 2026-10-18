// =====================================================================
//  app/(app)/admin/users/page.tsx         URL: /admin/users
//  Team management, ADMINS ONLY.
//
//  Server Component: loads everyone from the  profiles  table and hands
//  the list to <UserList>. Role changes, (de)activation and invitations
//  happen in ./actions.ts; after each one the page re-renders.
//
//  STEP 4 CHANGES
//    - "Invite person" button in the header
//    - Works out who is still "Invited" (hasn't accepted) by asking the
//      Supabase admin API which accounts are unconfirmed. Needs
//      SUPABASE_SECRET_KEY; without it the page still works and shows
//      a setup hint instead.
//
//  Anonymised (GDPR-erased) accounts are hidden: they no longer belong
//  to a person, and can't be reactivated.
// =====================================================================

import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminKey } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/layout/page-header";
import { UserList, type TeamMember } from "@/components/admin/user-list";
import { InviteUserDialog } from "@/components/admin/invite-user-dialog";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, ROLE_ORDER, type Profile } from "@/lib/roles";

export const metadata: Metadata = { title: "Users" };

// ids of accounts that were invited but never accepted
async function getPendingUserIds(): Promise<Set<string>> {
  if (!hasAdminKey()) return new Set();
  try {
    const admin = createAdminClient();
    // ~10 people: one page of up to 1000 is plenty
    const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) throw error;
    return new Set(data.users.filter((u) => !u.email_confirmed_at).map((u) => u.id));
  } catch (e) {
    console.error("listUsers failed:", e);
    return new Set(); // never break the page over a status badge
  }
}

export default async function AdminUsersPage() {
  const me = await requireRole(["admin"]);
  const supabase = await createClient();

  // Both requests run at the same time
  const [{ data, error }, pendingIds] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, full_name, role, is_active, avatar_url, created_at")
      .is("anonymised_at", null)
      .order("is_active", { ascending: false }) // active people first
      .order("full_name"),
    getPendingUserIds(),
  ]);

  const users: TeamMember[] = ((data ?? []) as (Profile & { created_at: string })[]).map((u) => ({
    ...u,
    pending: pendingIds.has(u.id),
  }));
  const activeCount = users.filter((u) => u.is_active && !u.pending).length;
  const invitedCount = users.filter((u) => u.is_active && u.pending).length;
  const inactiveCount = users.filter((u) => !u.is_active).length;

  // "3 active, 1 invited, 1 deactivated" — only the parts that apply
  const summary = [
    `${activeCount} active`,
    invitedCount > 0 && `${invitedCount} invited`,
    inactiveCount > 0 && `${inactiveCount} deactivated`,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <>
      <PageHeader
        title="Users"
        description={summary}
        actions={hasAdminKey() ? <InviteUserDialog /> : undefined}
      />

      {!hasAdminKey() && (
        <p className="mb-6 rounded-lg border bg-background p-4 text-sm text-muted-foreground">
          To invite people, add <code className="font-mono text-foreground">SUPABASE_SECRET_KEY</code> to
          your environment variables and restart the app.
        </p>
      )}

      {error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          The team list couldn&apos;t be loaded. Refresh the page to try again.
        </p>
      ) : (
        <UserList users={users} currentUserId={me.id} />
      )}

      {/* What each role means, so admins pick the right one */}
      <section aria-labelledby="roles-heading" className="mt-10 max-w-2xl">
        <h2 id="roles-heading" className="text-base font-semibold">
          What each role can do
        </h2>
        <dl className="mt-3 divide-y rounded-lg border bg-background">
          {ROLE_ORDER.map((role) => (
            <div key={role} className="grid gap-1 px-4 py-3 sm:grid-cols-[7rem_1fr] sm:gap-4">
              <dt className="text-sm font-medium">{ROLE_LABELS[role]}</dt>
              <dd className="text-sm text-muted-foreground">{ROLE_DESCRIPTIONS[role]}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
