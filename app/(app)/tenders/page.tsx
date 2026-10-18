// =====================================================================
//  app/(app)/tenders/page.tsx         URL: /tenders?view=open&q=...
//  The tender list. Every signed-in user can see it (RLS: read all).
//
//  URL parameters
//    view  open (default) | submitted | won | lost | all
//    q     search text: title, client or reference number
//
//  Sorting
//    Open tenders → nearest deadline first (what needs work now)
//    Other views  → most recently changed first
//
//  Archived (soft-deleted) tenders are never listed.
// =====================================================================

import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { TenderToolbar } from "@/components/tenders/tender-toolbar";
import { TenderList, type TenderListItem } from "@/components/tenders/tender-list";
import {
  cleanSearch,
  isTenderView,
  TENDER_VIEWS,
  type TenderStatus,
  type TenderView,
} from "@/lib/tenders";

export const metadata: Metadata = { title: "Tenders" };

type Props = {
  searchParams: Promise<{ view?: string; q?: string }>;
};

export default async function TendersPage({ searchParams }: Props) {
  const me = await requireProfile();
  const params = await searchParams;
  const view: TenderView = isTenderView(params.view) ? params.view : "open";
  const q = cleanSearch(params.q);
  const canCreate = me.role !== "viewer";

  const supabase = await createClient();

  // Same search filter for the list and for the tab counts.
  // "owner:profiles!tenders_owner_id_fkey(...)" pulls in the owner's
  // name through the owner_id foreign key (tenders has two links to
  // profiles — owner and creator — so we name the one we mean).
  const searchFilter = q
    ? `title.ilike.%${q}%,client_name.ilike.%${q}%,reference_no.ilike.%${q}%`
    : null;

  let listQuery = supabase
    .from("tenders")
    .select(
      "id, reference_no, title, client_name, status, priority, estimated_value, currency, submission_deadline, owner:profiles!tenders_owner_id_fkey(id, full_name, email)"
    )
    .is("archived_at", null);

  let countQuery = supabase.from("tenders").select("status").is("archived_at", null);

  if (searchFilter) {
    listQuery = listQuery.or(searchFilter);
    countQuery = countQuery.or(searchFilter);
  }

  const viewStatuses = TENDER_VIEWS.find((v) => v.key === view)?.statuses;
  if (viewStatuses) listQuery = listQuery.in("status", viewStatuses);

  listQuery =
    view === "open"
      ? listQuery.order("submission_deadline", { ascending: true, nullsFirst: false })
      : listQuery.order("updated_at", { ascending: false });

  // Both requests at the same time
  const [{ data: rows, error }, { data: statusRows }] = await Promise.all([
    listQuery.limit(500),
    countQuery,
  ]);

  const tenders = (rows ?? []) as unknown as TenderListItem[];

  // Count per tab
  const statuses = (statusRows ?? []).map((r) => r.status as TenderStatus);
  const counts = Object.fromEntries(
    TENDER_VIEWS.map((v) => [
      v.key,
      v.statuses ? statuses.filter((s) => v.statuses!.includes(s)).length : statuses.length,
    ])
  ) as Record<TenderView, number>;

  const totalWithoutSearch = !q && counts.all === 0;

  return (
    <>
      <PageHeader
        title="Tenders"
        description="Every bid your team is working on."
        actions={
          canCreate ? (
            <Link href="/tenders/new" className={buttonVariants()}>
              <Plus className="size-4" aria-hidden />
              New tender
            </Link>
          ) : undefined
        }
      />

      {totalWithoutSearch ? (
        // ---- Brand-new app: nothing at all yet ----
        <EmptyState
          title="No tenders yet"
          text={canCreate ? "Add your first tender to start tracking deadlines, documents and tasks." : "Tenders your team adds will appear here."}
          action={canCreate ? { href: "/tenders/new", label: "New tender" } : undefined}
        />
      ) : (
        <>
          <TenderToolbar view={view} q={q} counts={counts} />

          {error ? (
            <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              The tenders couldn&apos;t be loaded. Refresh the page to try again.
            </p>
          ) : tenders.length === 0 ? (
            <EmptyState
              title={q ? `Nothing matches “${q}”` : "No tenders here"}
              text={q ? "Try a different word, or search in All." : "Tenders with this status will appear here."}
              action={q ? { href: view === "open" ? "/tenders" : `/tenders?view=${view}`, label: "Clear search" } : undefined}
            />
          ) : (
            <TenderList tenders={tenders} />
          )}
        </>
      )}
    </>
  );
}

// Friendly message when a list is empty
function EmptyState({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="rounded-lg border border-dashed bg-background px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>
      {action && (
        <Link href={action.href} className={buttonVariants({ variant: "outline", className: "mt-4" })}>
          {action.label}
        </Link>
      )}
    </div>
  );
}
