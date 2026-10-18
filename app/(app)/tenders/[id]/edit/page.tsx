// =====================================================================
//  app/(app)/tenders/[id]/edit/page.tsx      URL: /tenders/<id>/edit
//  Edit a tender with the same form as "New tender", filled in.
//
//  Only people allowed to edit THIS tender get the form (database
//  function can_edit_tender); everyone else goes back to the tender.
//  Status is not edited here — that's the "Change status" step (2.4),
//  because each status change needs a note and is recorded in history.
// =====================================================================

import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { TenderForm } from "@/components/tenders/tender-form";
import { getTenderFormOptions } from "@/lib/tender-form-options";
import { utcIsoToZonedInput } from "@/lib/dates";
import type { Priority } from "@/lib/tender-input";

export const metadata: Metadata = { title: "Edit tender" };

type Props = { params: Promise<{ id: string }> };

export default async function EditTenderPage({ params }: Props) {
  const me = await requireRole(["admin", "manager", "member"]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [{ data: tender }, { data: canEdit }] = await Promise.all([
    supabase
      .from("tenders")
      .select(
        `id, reference_no, title, client_name, category, description, priority,
         estimated_value, currency, submission_deadline,
         owner:profiles!tenders_owner_id_fkey(id, full_name, email)`
      )
      .eq("id", id)
      .is("archived_at", null)
      .maybeSingle(),
    supabase.rpc("can_edit_tender", { p_tender_id: id }),
  ]);

  if (!tender) notFound();
  if (!canEdit) redirect(`/tenders/${id}`);

  const owner = tender.owner as unknown as { id: string; full_name: string; email: string } | null;

  // Keep the current owner in the list even if they were deactivated
  const options = await getTenderFormOptions(
    supabase,
    owner ? [{ id: owner.id, name: owner.full_name || owner.email }] : []
  );

  const deadline = utcIsoToZonedInput(tender.submission_deadline as string | null);

  return (
    <>
      <Link href={`/tenders/${id}`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden />
        {tender.reference_no}
      </Link>
      <PageHeader title="Edit tender" description={tender.title} />

      <TenderForm
        mode="edit"
        tenderId={id}
        cancelHref={`/tenders/${id}`}
        initial={{
          referenceNo: tender.reference_no,
          title: tender.title,
          clientName: tender.client_name,
          category: tender.category ?? "",
          description: tender.description ?? "",
          priority: tender.priority as Priority,
          estimatedValue: tender.estimated_value === null ? "" : String(tender.estimated_value),
          currency: tender.currency,
          deadlineDate: deadline.date,
          deadlineTime: deadline.time,
          ownerId: owner?.id ?? null,
        }}
        currencies={options.currencies.includes(tender.currency) ? options.currencies : [tender.currency, ...options.currencies]}
        owners={options.owners}
        canChooseOwner={me.role !== "member"}
        clientSuggestions={options.clientSuggestions}
        categorySuggestions={options.categorySuggestions}
      />
    </>
  );
}
