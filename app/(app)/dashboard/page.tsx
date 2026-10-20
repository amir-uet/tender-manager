// =====================================================================
//  app/(app)/dashboard/page.tsx         URL: /dashboard   Steps 6.1–6.2
//  How the bids are going, at a glance:
//
//    [Period ▾] [Owner ▾]
//    Open · Submitted · Won · Lost · Win rate · Pipeline value
//    Won and lost per month (chart)        Open bids by stage (chart)
//    Upcoming deadlines (14 days)          My open tasks
//    Latest changes                        Value in play by client (chart)
//
//  The numbers are explained in lib/dashboard.ts. Every tile links to
//  the matching tender list. Every chart has a Table view.
//
//  Step 7.6: "Print" button → the browser's print window (paper or
//  "Save as PDF"). On paper: no sidebar or filters, a "Dashboard
//  snapshot" line saying what's shown, A4 landscape (app/print.css).
// =====================================================================

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { StatTile } from "@/components/dashboard/stat-tile";
import { DashboardFilters } from "@/components/dashboard/dashboard-filters";
import { DeadlineList } from "@/components/dashboard/deadline-list";
import { MyTasksWidget } from "@/components/dashboard/my-tasks-widget";
import { ActivityFeed } from "@/components/activity/activity-feed";
import { ClientCard, OutcomeCard, StageCard } from "@/components/dashboard/dashboard-charts";
import { loadDashboard } from "@/lib/dashboard-data";
import {
  computeKpis,
  DEFAULT_PERIOD,
  formatCompactMoney,
  formatPercent,
  isPeriod,
  outcomesByMonth,
  PERIODS,
  periodRange,
  stageCounts,
  upcomingDeadlines,
  valueByClient,
} from "@/lib/dashboard";
import { dayKey } from "@/lib/activity";
import { APP_TIMEZONE } from "@/lib/config";
import { formatDateTime } from "@/lib/dates";
import { PrintButton } from "@/components/dashboard/print-button";

export const metadata: Metadata = { title: "Dashboard" };

type Props = { searchParams: Promise<{ period?: string; owner?: string }> };

export default async function DashboardPage({ searchParams }: Props) {
  const me = await requireProfile();
  const params = await searchParams;
  const period = isPeriod(params.period) ? params.period : DEFAULT_PERIOD;
  const owner = typeof params.owner === "string" && params.owner.length <= 40 ? params.owner : "all";

  const supabase = await createClient();
  const data = await loadDashboard(supabase, me.id, owner);

  // Company "today" and the chosen period
  const now = new Date();
  const today = dayKey(now);
  const range = periodRange(period, today);
  const k = computeKpis(data.tenders, { from: range.from, now, mainCurrency: data.mainCurrency });
  const deadlines = upcomingDeadlines(data.tenders, now, 14).slice(0, 8);

  // Money: main currency big, other currencies small underneath
  const [mainPipeline, ...otherPipeline] = k.pipeline;
  const wonMoney = k.wonValue.map((m) => formatCompactMoney(m.value, m.currency)).join(" + ");

  // Chart data (Step 6.2)
  const cur = data.mainCurrency;
  const months = outcomesByMonth(data.tenders, { today, from: range.from, mainCurrency: cur });
  const firstMonth = months[0].key;
  const otherCurrencyWins = data.tenders.some(
    (t) => t.status === "won" && t.currency !== cur && !!t.outcome_date && t.outcome_date.slice(0, 7) >= firstMonth
  );
  const stages = stageCounts(data.tenders, cur);
  const clients = valueByClient(data.tenders, { mainCurrency: cur, top: 6 });
  const periodLabel = PERIODS.find((p) => p.key === period)?.label ?? "";

  const firstName = me.full_name.split(" ")[0] || "there";
  const canSeeAllActivity = me.role === "admin" || me.role === "manager";

  // Step 7.6: on paper the filter dropdowns are hidden, so this line
  // says what the snapshot shows (same labels as the dropdowns)
  const ownerLabel =
    owner === "all" ? "Everyone" : owner === "me" ? "Only me" : (data.owners.find((o) => o.id === owner)?.name ?? "Everyone");
  const printedLine = `Dashboard snapshot  ·  ${periodLabel}  ·  Owner: ${ownerLabel}  ·  Printed ${formatDateTime(now)} (${APP_TIMEZONE}) by ${me.full_name || me.email}`;

  return (
    <>
      {/* Only on paper (print / Save as PDF) */}
      <p className="mb-3 hidden text-xs text-muted-foreground print:block">{printedLine}</p>

      <PageHeader
        title={`Welcome, ${firstName}`}
        description="How the bids are going, at a glance."
        actions={
          // Filters and the Print button are for the screen only
          <div className="flex flex-wrap gap-2 print:hidden">
            <DashboardFilters period={period} owner={owner} owners={data.owners} meId={me.id} />
            <PrintButton />
          </div>
        }
      />

      {/* ---------- Numbers ----------
          print:… classes (Step 7.6): on paper the desktop arrangement is
          used whatever the paper width (browsers print at different
          widths, so the usual lg:/xl: breakpoints aren't reliable). */}
      <section aria-label="Key numbers" className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6 print:grid-cols-6">
        <StatTile
          label="Open"
          value={String(k.open)}
          context={k.openDueSoon > 0 ? `${k.openDueSoon} due soon or overdue` : "Nothing due this week"}
          href="/tenders?view=open"
        />
        <StatTile label="Submitted" value={String(k.submitted)} context="Waiting for the result" href="/tenders?view=submitted" />
        <StatTile
          label="Won"
          value={String(k.won)}
          context={k.won > 0 ? `${wonMoney} ${range.label}` : `None ${range.label}`}
          href="/tenders?view=won"
        />
        <StatTile label="Lost" value={String(k.lost)} context={`${k.lost > 0 ? "" : "None "}${range.label}`.trim()} href="/tenders?view=lost" />
        <StatTile
          label="Win rate"
          value={k.winRate === null ? "–" : formatPercent(k.winRate)}
          context={k.decided > 0 ? `${k.won} of ${k.decided} decided ${range.label}` : `No results ${range.label}`}
        />
        <StatTile
          label="Pipeline value"
          value={mainPipeline ? formatCompactMoney(mainPipeline.value, mainPipeline.currency) : "–"}
          context={
            <>
              {k.pipelineCount} {k.pipelineCount === 1 ? "tender" : "tenders"} in play
              {otherPipeline.length > 0 && (
                <span className="block">+ {otherPipeline.map((m) => formatCompactMoney(m.value, m.currency)).join(" + ")}</span>
              )}
            </>
          }
        />
      </section>

      {/* ---------- Charts (Step 6.2) ---------- */}
      <div className="mb-6 grid gap-6 lg:grid-cols-3 print:grid-cols-3">
        <OutcomeCard
          className="min-w-0 lg:col-span-2 print:col-span-2"
          months={months}
          currency={cur}
          periodLabel={periodLabel}
          otherCurrencyWins={otherCurrencyWins}
        />
        <StageCard stages={stages} />
      </div>

      {/* ---------- Lists ---------- */}
      {/* min-w-0: a long tender title must not stretch a column wider
          than a phone screen (grid columns grow to fit otherwise) */}
      <div className="grid gap-6 lg:grid-cols-3 print:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2 print:col-span-2">
          <Panel
            title="Upcoming deadlines"
            description="Open tenders due in the next 14 days, and any that are overdue"
            footer={<FooterLink href="/tenders?view=open">All open tenders</FooterLink>}
          >
            <DeadlineList tenders={deadlines} />
          </Panel>

          <Panel
            title="Latest changes"
            description="Across all tenders"
            footer={canSeeAllActivity ? <FooterLink href="/activity">All activity</FooterLink> : undefined}
          >
            <div className="px-5 py-4">
              <ActivityFeed
                items={data.activity.items.slice(0, 8)}
                dayLabels={data.activity.dayLabels}
                tenders={data.activity.tenders}
                compact
              />
            </div>
          </Panel>
        </div>

        <div className="min-w-0 space-y-6 self-start">
          <Panel
            title="My open tasks"
            description={data.myTaskCount === 0 ? "All done" : `${data.myTaskCount} open ${data.myTaskCount === 1 ? "task" : "tasks"}`}
            footer={<FooterLink href="/tasks">My tasks</FooterLink>}
          >
            <MyTasksWidget tasks={data.myTasks} today={today} />
          </Panel>

          <ClientCard clients={clients.rows} leftOut={clients.leftOut} currency={cur} />
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------
// A white box with a title, its content, and an optional link below
// ---------------------------------------------------------------------
function Panel({
  title,
  description,
  footer,
  className,
  children,
}: {
  title: string;
  description?: string;
  footer?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const id = `panel-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <section aria-labelledby={id} className={`overflow-hidden rounded-lg border bg-background ${className ?? ""}`}>
      <div className="border-b px-5 py-3">
        <h2 id={id} className="text-base font-semibold">{title}</h2>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
      {/* Links like "All open tenders →" mean nothing on paper */}
      {footer && <div className="border-t px-5 py-2.5 print:hidden">{footer}</div>}
    </section>
  );
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
      {children}
      <ArrowRight className="size-3.5" aria-hidden />
    </Link>
  );
}
