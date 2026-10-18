// =====================================================================
//  app/(app)/dashboard/page.tsx
//  Placeholder dashboard inside the new app frame. The KPI cards and
//  charts replace this in Milestone 6.
//
//  Sign out has moved to the user menu (top right), so this page no
//  longer needs its own button.
// =====================================================================

import { getCurrentProfile } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";

export default async function DashboardPage() {
  // Same request as the layout → served from cache, no extra DB call
  const profile = await getCurrentProfile();
  const firstName = profile?.full_name.split(" ")[0] || "there";

  return (
    <>
      <PageHeader
        title={`Welcome, ${firstName}`}
        description="Open, submitted, won and lost tenders will be summarised here."
      />
      <div className="rounded-lg border border-dashed bg-background p-10 text-center text-sm text-muted-foreground">
        Dashboard charts arrive in Milestone 6.
      </div>
    </>
  );
}
