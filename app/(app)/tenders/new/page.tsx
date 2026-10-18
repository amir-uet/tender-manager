// =====================================================================
//  app/(app)/tenders/new/page.tsx       URL: /tenders/new
//  "New tender" page. Viewers are sent back (they can't create).
//
//  STEP 2.3 CHANGE: the option loading moved to
//  lib/tender-form-options.ts so the Edit page can share it.
// =====================================================================

import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { TenderForm } from "@/components/tenders/tender-form";
import { getNextReference, getTenderFormOptions } from "@/lib/tender-form-options";

export const metadata: Metadata = { title: "New tender" };

export default async function NewTenderPage() {
  const me = await requireRole(["admin", "manager", "member"]);
  const supabase = await createClient();

  const [referenceNo, options] = await Promise.all([
    getNextReference(supabase),
    // The creator is always offered as owner
    getTenderFormOptions(supabase, [{ id: me.id, name: me.full_name || me.email }]),
  ]);

  return (
    <>
      <Link href="/tenders" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden />
        Tenders
      </Link>
      <PageHeader title="New tender" description="Only the reference, title and client are required. You can fill in the rest later." />

      <TenderForm
        mode="create"
        cancelHref="/tenders"
        initial={{ referenceNo, priority: "medium", currency: options.defaultCurrency, ownerId: me.id }}
        currencies={options.currencies}
        owners={options.owners}
        canChooseOwner={me.role !== "member"}
        clientSuggestions={options.clientSuggestions}
        categorySuggestions={options.categorySuggestions}
      />
    </>
  );
}
