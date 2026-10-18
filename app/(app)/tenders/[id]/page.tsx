// =====================================================================
//  app/(app)/tenders/[id]/page.tsx      URL: /tenders/<id>
//  Placeholder so clicking a tender in the list works. Shows the basics;
//  the full detail page (tabs, edit, status changes) comes in Step 2.3.
// =====================================================================

import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/tenders/status-badge";
import type { TenderStatus } from "@/lib/tenders";

type Props = {
  // In Next.js 15+ route params are a Promise
  params: Promise<{ id: string }>;
};

export default async function TenderDetailPage({ params }: Props) {
  await requireProfile();
  const { id } = await params;

  // Not a valid id format → 404 straight away (saves a database call)
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const { data: tender } = await supabase
    .from("tenders")
    .select("id, reference_no, title, client_name, status")
    .eq("id", id)
    .is("archived_at", null)
    .maybeSingle();

  if (!tender) notFound();

  return (
    <>
      <Link href="/tenders" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden />
        Tenders
      </Link>
      <PageHeader title={tender.title} description={`${tender.reference_no}, ${tender.client_name}`} />
      <StatusBadge status={tender.status as TenderStatus} />
      <div className="mt-6 rounded-lg border border-dashed bg-background p-10 text-center text-sm text-muted-foreground">
        Full tender details arrive in Step 2.3.
      </div>
    </>
  );
}
