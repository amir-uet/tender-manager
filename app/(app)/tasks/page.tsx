// =====================================================================
//  app/(app)/tasks/page.tsx
//  Placeholder so the "My tasks" link works. Replaced in Milestone 3
//  by the list of tasks assigned to the signed-in user.
// =====================================================================

import { PageHeader } from "@/components/layout/page-header";

export default function TasksPage() {
  return (
    <>
      <PageHeader title="My tasks" description="Tasks assigned to you across all tenders." />
      <div className="rounded-lg border border-dashed bg-background p-10 text-center text-sm text-muted-foreground">
        Your task list arrives in Milestone 3.
      </div>
    </>
  );
}
