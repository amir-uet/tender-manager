// =====================================================================
//  app/(app)/tenders/[id]/page.tsx      URL: /tenders/<id>?tab=...
//  One tender: header, key facts, and tabs.
//    Overview   description + all details             (now)
//    Tasks      Milestone 3
//    Documents  Milestone 4
//    Activity   Milestone 5 (status history arrives in Step 2.4)
//
//  "Edit" only shows for people allowed to edit THIS tender, decided by
//  the database function can_edit_tender() — the same rule RLS uses.
// =====================================================================

import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Pencil } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { StatusBadge } from "@/components/tenders/status-badge";
import { Deadline } from "@/components/tenders/deadline";
import { isTenderTab, TenderTabs, type TenderTab } from "@/components/tenders/tender-tabs";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatMoney, type TenderStatus } from "@/lib/tenders";
import { PRIORITY_LABELS, type Priority } from "@/lib/tender-input";

type Person = { id: string; full_name: string; email: string } | null;

type TenderDetail = {
  id: string;
  reference_no: string;
  title: string;
  client_name: string;
  description: string | null;
  category: string | null;
  status: TenderStatus;
  priority: Priority;
  estimated_value: number | null;
  currency: string;
  submission_deadline: string | null;
  created_at: string;
  updated_at: string;
  outcome_date: string | null;
  outcome_reason: string | null;
  outcome_note: string | null;
  owner: Person;
  creator: Person;
};

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
};

// Loads one tender (null if missing, archived, or not a valid id).
// cache(): the page title and the page body share ONE database call.
const getTender = cache(async (id: string): Promise<TenderDetail | null> => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("tenders")
    .select(
      `id, reference_no, title, client_name, description, category, status, priority,
       estimated_value, currency, submission_deadline, created_at, updated_at,
       outcome_date, outcome_reason, outcome_note,
       owner:profiles!tenders_owner_id_fkey(id, full_name, email),
       creator:profiles!tenders_created_by_fkey(id, full_name, email)`
    )
    .eq("id", id)
    .is("archived_at", null)
    .maybeSingle();
  return data as unknown as TenderDetail | null;
});

// Browser tab title: "TND-2026-001 | Tender Manager"
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tender = await getTender((await params).id);
  return { title: tender ? tender.reference_no : "Tender" };
}

export default async function TenderDetailPage({ params, searchParams }: Props) {
  await requireProfile();
  const { id } = await params;
  const { tab: rawTab } = await searchParams;
  const tab: TenderTab = isTenderTab(rawTab) ? rawTab : "overview";

  const tender = await getTender(id);
  if (!tender) notFound();

  // Same rule as the database's RLS policy for updates
  const supabase = await createClient();
  const { data: canEdit } = await supabase.rpc("can_edit_tender", { p_tender_id: tender.id });

  const personName = (p: Person) => (p ? p.full_name || p.email : null);

  return (
    <>
      <Link href="/tenders" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden />
        Tenders
      </Link>

      {/* ---------- Header ---------- */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm tabular-nums text-muted-foreground">{tender.reference_no}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-balance">{tender.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <StatusBadge status={tender.status} />
            <span className="text-sm text-muted-foreground">{tender.client_name}</span>
          </div>
        </div>
        {canEdit && (
          <Link href={`/tenders/${tender.id}/edit`} className={buttonVariants({ variant: "outline", className: "shrink-0" })}>
            <Pencil className="size-4" aria-hidden />
            Edit
          </Link>
        )}
      </div>

      {/* ---------- Key facts ---------- */}
      <dl className="mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:grid-cols-4">
        <Fact label="Deadline">
          <Deadline deadline={tender.submission_deadline} status={tender.status} />
        </Fact>
        <Fact label="Estimated value">
          <span className="tabular-nums">{formatMoney(tender.estimated_value, tender.currency) ?? <Muted>Not set</Muted>}</span>
        </Fact>
        <Fact label="Owner">{personName(tender.owner) ?? <Muted>Unassigned</Muted>}</Fact>
        <Fact label="Priority">{PRIORITY_LABELS[tender.priority]}</Fact>
      </dl>

      <TenderTabs tenderId={tender.id} active={tab} />

      {/* ---------- Tab content ---------- */}
      {tab === "overview" && (
        <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
          <section aria-labelledby="desc-heading">
            <h2 id="desc-heading" className="mb-2 text-base font-semibold">Description</h2>
            {tender.description ? (
              // pre-wrap keeps the line breaks people typed
              <p className="max-w-prose whitespace-pre-wrap text-sm leading-relaxed">{tender.description}</p>
            ) : (
              <p className="text-sm text-muted-foreground">
                No description yet.{canEdit && " Add the scope and requirements with Edit."}
              </p>
            )}

            {/* Outcome, once a tender is won or lost */}
            {(tender.status === "won" || tender.status === "lost") && (
              <div className="mt-8">
                <h2 className="mb-2 text-base font-semibold">Outcome</h2>
                <dl className="space-y-2 text-sm">
                  <Row label="Result">{tender.status === "won" ? "Won" : "Lost"}</Row>
                  {tender.outcome_date && <Row label="Decided on">{formatDate(tender.outcome_date)}</Row>}
                  {tender.outcome_reason && <Row label="Reason">{tender.outcome_reason}</Row>}
                  {tender.outcome_note && <Row label="Note"><span className="whitespace-pre-wrap">{tender.outcome_note}</span></Row>}
                </dl>
              </div>
            )}
          </section>

          <aside aria-labelledby="details-heading" className="rounded-lg border bg-background p-5">
            <h2 id="details-heading" className="mb-3 text-base font-semibold">Details</h2>
            <dl className="space-y-3 text-sm">
              <Row label="Reference"><span className="tabular-nums">{tender.reference_no}</span></Row>
              <Row label="Client">{tender.client_name}</Row>
              <Row label="Category">{tender.category ?? <Muted>None</Muted>}</Row>
              <Row label="Deadline">
                {tender.submission_deadline ? formatDateTime(tender.submission_deadline) : <Muted>None</Muted>}
              </Row>
              <Row label="Created">
                {formatDate(tender.created_at)}
                {personName(tender.creator) && <span className="text-muted-foreground"> by {personName(tender.creator)}</span>}
              </Row>
              <Row label="Last updated">{formatDateTime(tender.updated_at)}</Row>
            </dl>
          </aside>
        </div>
      )}

      {tab === "tasks" && <ComingSoon text="Tasks and deadlines for this tender arrive in Milestone 3." />}
      {tab === "documents" && <ComingSoon text="Document uploads with version history arrive in Milestone 4." />}
      {tab === "activity" && <ComingSoon text="The full activity history arrives in Milestone 5. Status changes are recorded from Step 2.4." />}
    </>
  );
}

// ---------------------------------------------------------------------
// Small layout helpers
// ---------------------------------------------------------------------

// One cell in the key-facts strip
function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="bg-background p-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-sm font-medium">{children}</dd>
    </div>
  );
}

// Label on the left, value on the right (stacks on narrow screens)
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <span className="font-normal text-muted-foreground">{children}</span>;
}

function ComingSoon({ text }: { text: string }) {
  return (
    <div className="rounded-lg border border-dashed bg-background p-10 text-center text-sm text-muted-foreground">{text}</div>
  );
}
