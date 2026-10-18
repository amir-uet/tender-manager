// =====================================================================
//  app/(app)/admin/users/page.tsx
//  Placeholder for team management. ADMINS ONLY: requireRole() sends
//  anyone else back to the dashboard, even if they type the URL.
//  The real user list (roles, invite, deactivate) comes in Step 3.
// =====================================================================

import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";

export default async function AdminUsersPage() {
  await requireRole(["admin"]);

  return (
    <>
      <PageHeader title="Users" description="Invite your team and choose what each person can do." />
      <div className="rounded-lg border border-dashed bg-background p-10 text-center text-sm text-muted-foreground">
        User management arrives in Step 3 of this milestone.
      </div>
    </>
  );
}
