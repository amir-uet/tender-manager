// =====================================================================
//  app/(app)/tenders/page.tsx
//  Placeholder so the "Tenders" link works. Replaced in Milestone 2
//  by the tender list with filters and the "New tender" button.
// =====================================================================

import { PageHeader } from "@/components/layout/page-header";

export default function TendersPage() {
  return (
    <>
      <PageHeader title="Tenders" description="Every bid your team is working on." />
      <div className="rounded-lg border border-dashed bg-background p-10 text-center text-sm text-muted-foreground">
        The tender list arrives in Milestone 2.
      </div>
    </>
  );
}
