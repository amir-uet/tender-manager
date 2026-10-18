// =====================================================================
//  app/(app)/tenders/[id]/not-found.tsx
//  Shown inside the normal app frame when a tender link is wrong, or
//  the tender was archived. (Instead of the plain Next.js 404 page.)
// =====================================================================

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function TenderNotFound() {
  return (
    <div className="rounded-lg border border-dashed bg-background px-6 py-16 text-center">
      <p className="font-medium">This tender doesn&apos;t exist</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
        The link may be wrong, or the tender was archived.
      </p>
      <Link href="/tenders" className={buttonVariants({ variant: "outline", className: "mt-4" })}>
        Back to tenders
      </Link>
    </div>
  );
}
