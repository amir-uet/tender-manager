// =====================================================================
//  app/(app)/tenders/new/page.tsx       URL: /tenders/new
//  Placeholder so the "New tender" button works. The real form comes
//  in Step 2.2. Viewers are sent back: they can't create tenders.
// =====================================================================

import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";

export default async function NewTenderPage() {
  await requireRole(["admin", "manager", "member"]);

  return (
    <>
      <PageHeader title="New tender" />
      <div className="rounded-lg border border-dashed bg-background p-10 text-center text-sm text-muted-foreground">
        The tender form arrives in Step 2.2.{" "}
        <Link href="/tenders" className="font-medium text-primary hover:underline">
          Back to tenders
        </Link>
      </div>
    </>
  );
}
