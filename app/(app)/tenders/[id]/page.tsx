// =====================================================================
//  app/(app)/tenders/[id]/page.tsx      URL: /tenders/<id>?tab=...
//  One tender: header, key facts, and tabs.
//    Overview   description, details, team             (team: Step 2.5)
//    Tasks      tasks with assignees and due dates      (Step 3.1)
//    Documents  uploads grouped by category                (Step 4.1)
//               new versions, version history, restore     (Step 4.2)
//    Comments   conversations with replies and @mentions   (Step 5.1)
//    Activity   everything that changed, by whom and when   (Step 5.2)
//
//  "Edit" and "Change status" only show for people allowed to edit THIS
//  tender, decided by the database function can_edit_tender() — the
//  same rule RLS uses.
//
//  Step 7.2: "Export" (everyone) downloads the tender pack as Excel —
//  see app/api/export/tenders/[id]/route.ts.
// =====================================================================

import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Download, Pencil } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { StatusBadge } from "@/components/tenders/status-badge";
import { Deadline } from "@/components/tenders/deadline";
import { isTenderTab, TenderTabs, type TenderTab } from "@/components/tenders/tender-tabs";
import { ChangeStatusDialog } from "@/components/tenders/change-status-dialog";
import { TenderTeam } from "@/components/tenders/tender-team";
import { TaskList, type TaskItem } from "@/components/tasks/task-list";
import { DocumentList, type DocumentItem } from "@/components/documents/document-list";
import { CommentList, type CommentItem } from "@/components/comments/comment-list";
import { ActivityFeed } from "@/components/activity/activity-feed";
import { loadTenderActivity } from "@/lib/activity-data";
import type { MentionPerson } from "@/lib/mentions";
import { APP_TIMEZONE } from "@/lib/config";
import { formatDate, formatDateTime, todayIso } from "@/lib/dates";
import { formatMoney, lostReasonLabel, type TenderStatus } from "@/lib/tenders";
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
  const me = await requireProfile();
  const { id } = await params;
  const { tab: rawTab } = await searchParams;
  const tab: TenderTab = isTenderTab(rawTab) ? rawTab : "overview";

  const tender = await getTender(id);
  if (!tender) notFound();

  const supabase = await createClient();
  const onOverview = tab === "overview";
  const onTasks = tab === "tasks";
  const onDocuments = tab === "documents";
  const onComments = tab === "comments";
  const [
    { data: canEdit }, { data: docSummary }, activity, { data: teamRows }, { data: people },
    { data: openTaskRows }, { data: taskRows }, { data: documentRows },
    { count: commentCount }, { data: commentRows }, { data: mentionPeople },
  ] = await Promise.all([
    // Same rule as the database's RLS policy for updates
    supabase.rpc("can_edit_tender", { p_tender_id: tender.id }),
    // All documents' categories: the count on the tab, and whether a
    // proposal exists ("Submitted" needs one)
    supabase.from("documents").select("id, category").eq("tender_id", tender.id),
    // The activity feed, only when the Activity tab is open
    tab === "activity" ? loadTenderActivity(supabase, tender.id, tender.currency) : Promise.resolve(null),
    // Team members (Overview tab). Two links to profiles exist on this
    // table (user_id and added_by), so we name the one we mean.
    onOverview
      ? supabase
          .from("tender_members")
          .select("user_id, added_at, person:profiles!tender_members_user_id_fkey(id, full_name, email)")
          .eq("tender_id", tender.id)
          .order("added_at")
      : Promise.resolve({ data: null }),
    // Active people who can work on tenders: team candidates (Overview)
    // and possible task assignees (Tasks)
    onOverview || onTasks
      ? supabase
          .from("profiles")
          .select("id, full_name, email")
          .eq("is_active", true)
          .in("role", ["admin", "manager", "member"])
          .is("anonymised_at", null)
          .order("full_name")
      : Promise.resolve({ data: null }),
    // Open tasks, for the count on the Tasks tab
    supabase.from("tasks").select("id").eq("tender_id", tender.id).eq("status", "open"),
    // All tasks (Tasks tab). tasks links to profiles twice (assignee and
    // creator), so we name the assignee link.
    onTasks
      ? supabase
          .from("tasks")
          .select("id, title, description, due_date, priority, status, completed_at, assignee_id, assignee:profiles!tasks_assignee_id_fkey(id, full_name, email)")
          .eq("tender_id", tender.id)
          .order("due_date", { ascending: true, nullsFirst: false })
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: null }),
    // Documents with ALL their versions (Documents tab + version
    // history). Two links exist between documents and
    // document_versions, so we name the "versions belong to a
    // document" one. current_version_id says which one is current.
    onDocuments
      ? supabase
          .from("documents")
          .select(
            `id, name, category, current_version_id,
             versions:document_versions!document_versions_document_id_fkey(id, version_no, file_name, file_size,
               uploaded_at, change_note, uploader:profiles!document_versions_uploaded_by_fkey(full_name, email))`
          )
          .eq("tender_id", tender.id)
          .order("name")
      : Promise.resolve({ data: null }),
    // Number of comments, for the count on the Comments tab
    // (head: true = count only, no rows downloaded)
    supabase.from("comments").select("id", { count: "exact", head: true }).eq("tender_id", tender.id),
    // All comments with their author (Comments tab), oldest first
    onComments
      ? supabase
          .from("comments")
          .select("id, parent_id, body, mentions, created_at, edited_at, author:profiles!comments_author_id_fkey(id, full_name, email)")
          .eq("tender_id", tender.id)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: null }),
    // Everyone who can be @mentioned: all active people, viewers too
    // (they can read the comment even though they can't reply)
    onComments
      ? supabase
          .from("profiles")
          .select("id, full_name, email")
          .eq("is_active", true)
          .is("anonymised_at", null)
          .order("full_name")
      : Promise.resolve({ data: null }),
  ]);
  const documentCount = (docSummary ?? []).length;
  const hasProposal = (docSummary ?? []).some((d) => d.category === "proposal");

  // ---- Team: owner, current members, and who can still be added ----
  type PersonRow = { id: string; full_name: string; email: string };
  const toPerson = (p: PersonRow) => ({ id: p.id, name: p.full_name || p.email, email: p.email });
  const teamMembers = ((teamRows ?? []) as unknown as { person: PersonRow | null }[])
    .map((r) => r.person)
    .filter((p): p is PersonRow => !!p && p.id !== tender.owner?.id)
    .map(toPerson);
  const onTeam = new Set([tender.owner?.id, ...teamMembers.map((m) => m.id)]);
  const candidates = ((people ?? []) as PersonRow[]).filter((p) => !onTeam.has(p.id)).map(toPerson);
  // Owner, managers and admins can change the team
  const canManageTeam = me.role === "admin" || me.role === "manager" || tender.owner?.id === me.id;

  // Today in the company time zone, "YYYY-MM-DD" (default result date)
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());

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
        <div className="flex shrink-0 flex-wrap gap-2">
          {canEdit && (
            <>
              <ChangeStatusDialog
                tenderId={tender.id}
                currentStatus={tender.status}
                hasProposal={hasProposal}
                today={today}
              />
              <Link href={`/tenders/${tender.id}/edit`} className={buttonVariants({ variant: "outline" })}>
                <Pencil className="size-4" aria-hidden />
                Edit
              </Link>
            </>
          )}
          {/* Step 7.2: Excel pack of this tender — for everyone, viewers
              included (it only contains what they can already see).
              A plain link: the browser saves the file the server sends. */}
          <a
            href={`/api/export/tenders/${tender.id}`}
            download
            aria-label="Export this tender to Excel"
            title="Export this tender to Excel"
            className={buttonVariants({ variant: "outline" })}
          >
            <Download className="size-4" aria-hidden />
            Export
          </a>
        </div>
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

      <TenderTabs
        tenderId={tender.id}
        active={tab}
        counts={{ tasks: (openTaskRows ?? []).length, documents: documentCount, comments: commentCount ?? 0 }}
      />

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
                  {tender.outcome_reason && <Row label="Reason">{lostReasonLabel(tender.outcome_reason)}</Row>}
                  {tender.outcome_note && <Row label="Note"><span className="whitespace-pre-wrap">{tender.outcome_note}</span></Row>}
                </dl>
              </div>
            )}
          </section>

          {/* Right column: details + team */}
          <div className="space-y-6">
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

            <TenderTeam
              tenderId={tender.id}
              owner={tender.owner ? toPerson(tender.owner) : null}
              members={teamMembers}
              candidates={candidates}
              canManage={canManageTeam}
            />
          </div>
        </div>
      )}

      {tab === "tasks" && (
        <TaskList
          tenderId={tender.id}
          tasks={(taskRows ?? []) as unknown as TaskItem[]}
          people={((people ?? []) as PersonRow[]).map((p) => ({ id: p.id, name: p.full_name || p.email }))}
          canEdit={!!canEdit}
          meId={me.id}
          isViewer={me.role === "viewer"}
          today={todayIso()}
        />
      )}
      {tab === "documents" && (
        <DocumentList
          tenderId={tender.id}
          documents={((documentRows ?? []) as unknown as DocumentItem[]).map((d) => ({
            ...d,
            // Newest version first (for the history and the badge)
            versions: [...(d.versions ?? [])].sort((a, b) => b.version_no - a.version_no),
          }))}
          canUpload={!!canEdit}
          canDelete={me.role === "admin" || me.role === "manager"}
        />
      )}
      {tab === "comments" && (
        <CommentList
          tenderId={tender.id}
          comments={(commentRows ?? []) as unknown as CommentItem[]}
          people={(mentionPeople ?? []) as MentionPerson[]}
          me={{ id: me.id, role: me.role }}
          // "now" from the server, so "5 min ago" is the same on the
          // server and in the browser
          now={new Date().toISOString()}
        />
      )}
      {tab === "activity" && activity && (
        <section aria-labelledby="activity-heading" className="max-w-3xl">
          <div className="mb-4">
            <h2 id="activity-heading" className="text-base font-semibold">Activity</h2>
            <p className="text-sm text-muted-foreground">
              Every change to this tender, its tasks, documents and comments. Recorded automatically and can&apos;t be edited.
            </p>
          </div>
          <ActivityFeed
            items={activity.items}
            dayLabels={activity.dayLabels}
            truncated={activity.truncated}
            limit={activity.limit}
          />
        </section>
      )}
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
