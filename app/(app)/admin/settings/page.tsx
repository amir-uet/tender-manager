// =====================================================================
//  app/(app)/admin/settings/page.tsx      URL: /admin/settings
//  Company-wide settings, ADMINS ONLY.                        Step 8.2
//
//  Data retention:
//    • how many years closed tenders are kept before they're archived
//    • which tenders the rule would archive now (+ "Archive now")
//    • archived tenders, newest first (+ "Restore")
//
//  The rule itself is in the database (0004_retention.sql) and runs
//  every morning with the daily job (app/api/cron/reminders/route.ts).
//
//  Step 8.3: "Audit log" button in the header.
// =====================================================================

import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ShieldCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/tenders/status-badge";
import { ArchiveNowButton, RestoreTenderButton, RetentionForm } from "@/components/admin/retention-controls";
import { formatDate, formatDay } from "@/lib/dates";
import { parseRetentionYears, RETENTION_KEY } from "@/lib/retention";
import type { TenderStatus } from "@/lib/tenders";

export const metadata: Metadata = { title: "Settings" };

type TenderLine = {
  id: string;
  reference_no: string;
  title: string;
  client_name: string;
  status: TenderStatus;
};

export default async function SettingsPage() {
  await requireRole(["admin"]);
  const supabase = await createClient();

  const [{ data: setting }, due, { data: archivedRows }] = await Promise.all([
    supabase.from("app_settings").select("value").eq("key", RETENTION_KEY).maybeSingle(),
    supabase.rpc("tenders_due_for_archive"),
    supabase
      .from("tenders")
      .select("id, reference_no, title, client_name, status, archived_at")
      .not("archived_at", "is", null)
      .order("archived_at", { ascending: false })
      .limit(100),
  ]);

  const years = parseRetentionYears(setting?.value);
  // The database functions are missing until 0004_retention.sql is run
  const needsMigration = due.error?.code === "PGRST202";
  const dueRows = (due.data ?? []) as (TenderLine & { closed_on: string })[];
  const archived = (archivedRows ?? []) as (TenderLine & { archived_at: string })[];

  return (
    <>
      <PageHeader
        title="Settings"
        description="Company-wide settings. Only admins see this page."
        actions={
          // Step 8.3 (also how phones reach the audit log)
          <Link href="/admin/audit" className={buttonVariants({ variant: "outline" })}>
            <ShieldCheck className="size-4" aria-hidden />
            Audit log
          </Link>
        }
      />

      <div className="max-w-3xl space-y-6">
        {needsMigration && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            The database isn&apos;t updated yet. Run <code className="font-mono">supabase/migrations/0004_retention.sql</code> in
            Supabase → SQL Editor, then reload this page.
          </p>
        )}

        {/* ---------- The rule ---------- */}
        <section aria-labelledby="retention-heading" className="rounded-lg border bg-background p-5 sm:p-6">
          <h2 id="retention-heading" className="text-base font-semibold">Data retention</h2>
          <p className="mt-1 mb-5 max-w-prose text-sm text-muted-foreground">
            Won, Lost, Cancelled and No-bid tenders are archived automatically once they&apos;ve been closed this long.
            Archived tenders are hidden from the lists, dashboard, search and exports. Nothing is deleted, and you can
            restore them below.
          </p>

          <RetentionForm key={years} years={years} />

          <details className="mt-5 text-sm text-muted-foreground">
            <summary className="cursor-pointer font-medium text-foreground">How it works</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                The closing date is the result date (Won / Lost); otherwise the date the tender got its current status;
                otherwise the date it was last changed.
              </li>
              <li>The rule runs every morning with the reminder job. &ldquo;Archive now&rdquo; runs it straight away.</li>
              <li>Restored tenders are kept: the rule won&apos;t archive them again.</li>
              <li>The activity log records every archive and restore, and who did it.</li>
            </ul>
          </details>
        </section>

        {/* ---------- Due now ---------- */}
        <section aria-labelledby="due-heading" className="overflow-hidden rounded-lg border bg-background">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
            <div>
              <h2 id="due-heading" className="text-base font-semibold">Due to be archived</h2>
              <p className="text-xs text-muted-foreground">
                {years === 0
                  ? "Automatic archiving is off."
                  : `Closed more than ${years} ${years === 1 ? "year" : "years"} ago — archived at the next daily run.`}
              </p>
            </div>
            {dueRows.length > 0 && <ArchiveNowButton count={dueRows.length} />}
          </div>
          {dueRows.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted-foreground">
              {years === 0 ? "Nothing will be archived automatically." : "Nothing is due."}
            </p>
          ) : (
            <ul className="divide-y">
              {dueRows.map((t) => (
                <TenderRow key={t.id} t={t} link meta={`Closed ${formatDay(t.closed_on)}`} />
              ))}
            </ul>
          )}
        </section>

        {/* ---------- Archived ---------- */}
        <section aria-labelledby="archived-heading" className="overflow-hidden rounded-lg border bg-background">
          <div className="border-b px-5 py-3">
            <h2 id="archived-heading" className="text-base font-semibold">Archived tenders</h2>
            <p className="text-xs text-muted-foreground">
              {archived.length === 0
                ? "None yet."
                : `Newest first${archived.length === 100 ? " (latest 100)" : ""}. Restore brings one back to the lists.`}
            </p>
          </div>
          {archived.length > 0 && (
            <ul className="divide-y">
              {archived.map((t) => (
                <TenderRow
                  key={t.id}
                  t={t}
                  meta={`Archived ${formatDate(t.archived_at)}`}
                  action={<RestoreTenderButton tenderId={t.id} reference={t.reference_no} />}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

// One tender: reference · title, client, status, a date, optional button
function TenderRow({ t, meta, link, action }: { t: TenderLine; meta: string; link?: boolean; action?: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">
          {link ? (
            <Link href={`/tenders/${t.id}`} className="hover:underline">{t.title}</Link>
          ) : (
            t.title
          )}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {t.reference_no} · {t.client_name}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <StatusBadge status={t.status} />
        <span className="text-xs tabular-nums text-muted-foreground">{meta}</span>
        {action}
      </div>
    </li>
  );
}
