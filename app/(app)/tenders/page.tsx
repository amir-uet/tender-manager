// =====================================================================
//  app/(app)/tenders/page.tsx         URL: /tenders?view=open&q=...
//  The tender list. Every signed-in user can see it (RLS: read all).
//
//  URL parameters
//    view  open (default) | submitted | won | lost | all
//    q     search words — all must appear in the title, client,
//          reference or description (partial words work)      Step 6.3
//    owner, client, category, priority, due, min, max, sort    Step 6.3
//          see lib/tender-filters.ts
//
//  Sorting (unless "sort" says otherwise)
//    Open tenders → nearest deadline first (what needs work now)
//    Other views  → most recently changed first
//
//  The tab counts use the same search and filters, so they always
//  match what you'd see on each tab. Archived tenders are never listed.
//
//  Step 6.5: your saved filters are loaded too (only your own — RLS).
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
import {
  activeFilterCount,
  applyTenderFilters,
  EMPTY_FILTERS,
  parseFilters,
  tendersUrl,
} from "@/lib/tender-filters";
import { savedHref } from "@/lib/saved-filters";

export const metadata: Metadata = { title: "Tenders" };

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function TendersPage({ searchParams }: Props) {
  const me = await requireProfile();
  const params = await searchParams;
  const view: TenderView = isTenderView(params.view) ? params.view : "open";
  const q = cleanSearch(Array.isArray(params.q) ? params.q[0] : params.q);
  const filters = parseFilters(params);
  const filtering = !!q || activeFilterCount(filters) > 0;
  const canCreate = me.role !== "viewer";

  const supabase = await createClient();
  const now = new Date();

  // "owner:profiles!tenders_owner_id_fkey(...)" pulls in the owner's
  // name through the owner_id foreign key (tenders has two links to
  // profiles — owner and creator — so we name the one we mean).
  let listQuery = supabase
    .from("tenders")
    .select(
      "id, reference_no, title, client_name, status, priority, estimated_value, currency, submission_deadline, owner:profiles!tenders_owner_id_fkey(id, full_name, email)"
    )
    .is("archived_at", null);
  let countQuery = supabase.from("tenders").select("status").is("archived_at", null);

  // Same search + filters for the list and for the tab counts
  listQuery = applyTenderFilters(listQuery, q, filters, { meId: me.id, now });
  countQuery = applyTenderFilters(countQuery, q, filters, { meId: me.id, now });

  const viewStatuses = TENDER_VIEWS.find((v) => v.key === view)?.statuses;
  if (viewStatuses) listQuery = listQuery.in("status", viewStatuses);

  // Order: chosen sort, or the view's normal order
  const sort = filters.sort ?? (view === "open" ? "deadline" : "updated");
  if (sort === "deadline") listQuery = listQuery.order("submission_deadline", { ascending: true, nullsFirst: false });
  if (sort === "updated") listQuery = listQuery.order("updated_at", { ascending: false });
  if (sort === "value") listQuery = listQuery.order("estimated_value", { ascending: false, nullsFirst: false });
  if (sort === "reference") listQuery = listQuery.order("reference_no", { ascending: false });

  // All requests at the same time (the last two fill the Filters panel)
  const [{ data: rows, error }, { data: statusRows }, { data: people }, { data: tenderFacts }, { data: savedRows }] = await Promise.all([
    listQuery.limit(500),
    countQuery,
    supabase
      .from("profiles")
      .select("id, full_name, email")
      .eq("is_active", true)
      .in("role", ["admin", "manager", "member"])
      .is("anonymised_at", null)
      .order("full_name"),
    // Clients and categories in use, for the dropdowns
    supabase.from("tenders").select("client_name, category").is("archived_at", null),
    // My saved filters, oldest first (Step 6.5)
    supabase.from("saved_filters").select("id, name, filters").order("created_at"),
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

  // Filter choices: unique, A–Z
  const sortedUnique = (values: (string | null)[]) =>
    [...new Set(values.map((v) => v?.trim()).filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b));
  const clients = sortedUnique((tenderFacts ?? []).map((t) => t.client_name as string));
  const categories = sortedUnique((tenderFacts ?? []).map((t) => t.category as string | null));
  const owners = (people ?? []).map((p) => ({ id: p.id as string, name: (p.full_name as string) || (p.email as string) }));
  const saved = (savedRows ?? []).map((s) => ({
    id: s.id as string,
    name: s.name as string,
    href: savedHref((s.filters ?? {}) as Record<string, unknown>),
  }));

  const nothingAtAll = !filtering && counts.all === 0;
  const clearHref = tendersUrl(view, "", EMPTY_FILTERS);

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

      {nothingAtAll ? (
        // ---- Brand-new app: nothing at all yet ----
        <EmptyState
          title="No tenders yet"
          text={canCreate ? "Add your first tender to start tracking deadlines, documents and tasks." : "Tenders your team adds will appear here."}
          action={canCreate ? { href: "/tenders/new", label: "New tender" } : undefined}
        />
      ) : (
        <>
          <TenderToolbar
            view={view}
            q={q}
            counts={counts}
            filters={filters}
            owners={owners}
            clients={clients}
            categories={categories}
            meId={me.id}
            saved={saved}
          />

          {error ? (
            <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              The tenders couldn&apos;t be loaded. Refresh the page to try again.
            </p>
          ) : tenders.length === 0 ? (
            <EmptyState
              title={q ? `Nothing matches “${q}”` : filtering ? "No tenders match these filters" : "No tenders here"}
              text={
                filtering
                  ? counts.all > 0
                    ? "Some match on another tab — see the counts above. Or clear the search and filters."
                    : "Try other words or fewer filters."
                  : "Tenders with this status will appear here."
              }
              action={filtering ? { href: clearHref, label: "Clear search and filters" } : undefined}
            />
          ) : (
            <>
              <TenderList tenders={tenders} />
              {filtering && (
                <p className="mt-3 text-xs text-muted-foreground">
                  {tenders.length} {tenders.length === 1 ? "tender matches" : "tenders match"} on this tab.
                </p>
              )}
            </>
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
