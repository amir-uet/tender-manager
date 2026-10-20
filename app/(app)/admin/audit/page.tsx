// =====================================================================
//  app/(app)/admin/audit/page.tsx      URL: /admin/audit       Step 8.3
//  The audit log, ADMINS ONLY: security and admin events — who did
//  what, and when. Newest first, 100 per page.
//
//    ?category=signins|users|data|retention   the tabs
//    ?person=<id>                              by or about one person
//    ?before=<id>                              older entries (paging)
//
//  Business changes (tenders, tasks, documents, comments) are on the
//  Activity page instead. Entries are kept for 2 years.
//
//  STEP 9.1 CHANGE: on phones the tab row keeps the active tab in view.
// =====================================================================

import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Download, KeyRound, ShieldCheck, Archive, Users } from "lucide-react";
import { cn } from "cn";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { AuditPersonFilter } from "@/components/admin/audit-person-filter";
import { ScrollStrip } from "@/components/layout/scroll-strip";
import { loadAuditEvents, parseAuditFilters, type AuditFilters } from "@/lib/audit-data";
import { AUDIT_CATEGORIES, auditWhat, auditWho, categoryOf, isAuditCategory, type AuditCategory } from "@/lib/audit-labels";
import { dayKey, dayLabel } from "@/lib/activity";
import { APP_TIMEZONE } from "@/lib/config";

export const metadata: Metadata = { title: "Audit log" };

const PAGE_SIZE = 100;

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// URL for a filter combination (empty parts left out)
function auditUrl(path: string, f: Partial<AuditFilters>) {
  const p = new URLSearchParams();
  if (f.category) p.set("category", f.category);
  if (f.person) p.set("person", f.person);
  if (f.before) p.set("before", String(f.before));
  const qs = p.toString();
  return qs ? `${path}?${qs}` : path;
}

// A small icon per kind of entry (colour-neutral on purpose)
const CATEGORY_ICON: Record<AuditCategory, typeof KeyRound> = {
  signins: KeyRound,
  users: Users,
  data: Download,
  retention: Archive,
};

const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: APP_TIMEZONE, hour: "2-digit", minute: "2-digit", hour12: false });

export default async function AuditPage({ searchParams }: Props) {
  await requireRole(["admin"]);
  const filters = parseAuditFilters(await searchParams, isAuditCategory);
  const supabase = await createClient();

  const [{ rows, hasMore, error }, { data: people }] = await Promise.all([
    loadAuditEvents(supabase, filters, PAGE_SIZE),
    // Everyone who could appear in the log, for the Person filter
    supabase.from("profiles").select("id, full_name, email, anonymised_at").order("full_name"),
  ]);

  const personChoices = (people ?? []).map((p) => ({
    id: p.id as string,
    // Several "Former user" accounts can exist: tell them apart
    name: p.anonymised_at ? `Former user · ${String(p.id).slice(0, 4)}` : ((p.full_name as string) || (p.email as string)),
  }));

  // Group by day (company time zone), newest first
  const now = new Date();
  const days: { day: string; rows: typeof rows }[] = [];
  for (const r of rows) {
    const day = dayKey(r.at);
    if (days.at(-1)?.day !== day) days.push({ day, rows: [] });
    days.at(-1)!.rows.push(r);
  }

  const tabs = [{ key: null, label: "All" }, ...AUDIT_CATEGORIES.map((c) => ({ key: c.key, label: c.label }))];
  const exportHref = auditUrl("/api/admin/audit/export", { category: filters.category, person: filters.person });

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Sign-ins, user changes, exports and retention — who did what, and when. Kept for 2 years."
        actions={
          <a href={exportHref} download className={buttonVariants({ variant: "outline" })} aria-label="Download this list (Excel)">
            <Download className="size-4" aria-hidden />
            Download
          </a>
        }
      />

      {/* Tabs + person filter */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <ScrollStrip label="Kind of entry" activeKey={filters.category ?? "all"} className="-mx-4 w-[calc(100%+2rem)] overflow-x-auto px-4 sm:mx-0 sm:w-auto sm:px-0">
          <ul className="flex w-max gap-1 rounded-lg bg-muted p-1">
            {tabs.map((t) => {
              const active = (t.key ?? null) === filters.category;
              return (
                <li key={t.label}>
                  <Link
                    href={auditUrl("/admin/audit", { category: t.key, person: filters.person })}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "block rounded-md px-3 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {t.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </ScrollStrip>
        <AuditPersonFilter
          people={personChoices}
          person={filters.person}
          baseHref={auditUrl("/admin/audit", { category: filters.category })}
        />
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {error.includes("audit_events")
            ? "The database isn't updated yet: run supabase/migrations/0005_audit_log.sql in Supabase, then reload."
            : "The audit log couldn't be loaded. Refresh the page to try again."}
        </p>
      ) : rows.length === 0 ? (
        <div className="rounded-lg border border-dashed bg-background px-6 py-12 text-center">
          <ShieldCheck className="mx-auto size-6 text-muted-foreground" aria-hidden />
          <p className="mt-2 font-medium">No entries{filters.category || filters.person ? " match these filters" : " yet"}</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            Sign-ins, user changes, exports and retention actions appear here as they happen.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {days.map(({ day, rows: dayRows }) => (
            <section key={day} aria-label={dayLabel(day, now)}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{dayLabel(day, now)}</h2>
              <ul className="divide-y overflow-hidden rounded-lg border bg-background">
                {dayRows.map((r) => {
                  const event = { action: r.action, details: r.details, actorId: r.actorId, subjectUserId: r.subjectUserId };
                  const category = categoryOf(r.action);
                  const Icon = category ? CATEGORY_ICON[category] : ShieldCheck;
                  return (
                    // Every cell has a fixed place:
                    //   phone:   [icon] who ............. time
                    //                  what
                    //   desktop: [icon] who | what ...... time
                    <li key={r.id} className="grid grid-cols-[1.25rem_1fr_auto] items-start gap-x-3 px-4 py-2.5 sm:grid-cols-[1.25rem_12rem_1fr_auto]">
                      <Icon className="col-start-1 row-start-1 mt-0.5 size-4 text-muted-foreground" aria-hidden />
                      <span className="col-start-2 row-start-1 truncate text-sm font-medium">{auditWho(event, r.actor)}</span>
                      <span className="col-start-2 row-start-2 text-sm text-muted-foreground sm:col-start-3 sm:row-start-1 sm:text-foreground">
                        {auditWhat(event, r.subject)}
                      </span>
                      <time dateTime={r.at} className="col-start-3 row-start-1 text-xs tabular-nums text-muted-foreground sm:col-start-4">
                        {timeFmt.format(new Date(r.at))}
                      </time>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {/* Paging */}
      {(hasMore || filters.before) && (
        <div className="mt-6 flex items-center justify-between text-sm">
          {filters.before ? (
            <Link href={auditUrl("/admin/audit", { category: filters.category, person: filters.person })} className="font-medium text-primary hover:underline">
              Newest entries
            </Link>
          ) : <span />}
          {hasMore && (
            <Link
              href={auditUrl("/admin/audit", { ...filters, before: rows.at(-1)!.id })}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              Older entries
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          )}
        </div>
      )}
    </>
  );
}
