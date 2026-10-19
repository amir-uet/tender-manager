// =====================================================================
//  components/activity/activity-feed.tsx                     Step 5.2
//  The activity timeline: who changed what, grouped by day, newest
//  first, with filter buttons (All · Status · Details · Tasks ·
//  Documents · Comments).
//
//  The sentences are built on the server (lib/activity.ts); this
//  component only shows them and filters them.
//
//  Used on a tender's Activity tab (Step 5.2) and on the Activity page
//  for all tenders (Step 5.3), where `tenders` adds a line saying which
//  tender each change belongs to. `compact` = Dashboard widget (6.1).
// =====================================================================
"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRightLeft, FileText, ListChecks, MessageSquare, Pencil, type LucideIcon } from "lucide-react";
import { cn } from "cn";
import { StatusBadge } from "@/components/tenders/status-badge";
import { formatDateTime } from "@/lib/dates";
import { actorName, KIND_LABELS, type ActivityKind, type FeedItem } from "@/lib/activity";

const KIND_ICONS: Record<ActivityKind, LucideIcon> = {
  status: ArrowRightLeft,
  tender: Pencil,
  task: ListChecks,
  document: FileText,
  comment: MessageSquare,
};

const FILTERS: ("all" | ActivityKind)[] = ["all", "status", "tender", "task", "document", "comment"];

type Props = {
  items: FeedItem[];                  // newest first
  dayLabels: Record<string, string>;  // "2026-10-19" → "Today" (made on the server)
  truncated?: boolean;                // only the latest N changes were loaded
  limit?: number;
  // All-tenders page: tender id → reference and title
  tenders?: Record<string, { reference_no: string; title: string }>;
  // Dashboard (Step 6.1): no filter buttons, tighter spacing
  compact?: boolean;
};

export function ActivityFeed({ items, dayLabels, truncated, limit, tenders, compact }: Props) {
  const [filter, setFilter] = useState<"all" | ActivityKind>("all");

  const count = (k: "all" | ActivityKind) => (k === "all" ? items.length : items.filter((i) => i.kind === k).length);
  const shown = filter === "all" ? items : items.filter((i) => i.kind === filter);

  // Group consecutive items by day (they are already newest first)
  const days: { day: string; items: FeedItem[] }[] = [];
  for (const item of shown) {
    const last = days[days.length - 1];
    if (last && last.day === item.day) last.items.push(item);
    else days.push({ day: item.day, items: [item] });
  }

  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">No activity recorded yet.</p>;
  }

  return (
    <div>
      {/* Filter buttons, with how many of each (not on the Dashboard) */}
      <div role="group" aria-label="Show" className={cn("mb-6 flex flex-wrap gap-2", compact && "hidden")}>
        {FILTERS.filter((k) => k === "all" || count(k) > 0).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={filter === k}
            onClick={() => setFilter(k)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
              filter === k
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-background text-muted-foreground hover:text-foreground"
            )}
          >
            {k === "all" ? "All" : KIND_LABELS[k]}
            <span className="ml-1.5 tabular-nums opacity-70">{count(k)}</span>
          </button>
        ))}
      </div>

      <div className={compact ? "space-y-5" : "space-y-8"}>
        {days.map((group) => (
          <section key={group.day} aria-label={dayLabels[group.day] ?? group.day}>
            <h3 className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {dayLabels[group.day] ?? group.day}
            </h3>
            <ol className={compact ? "space-y-4" : "space-y-5"}>
              {group.items.map((item, i) => (
                <FeedRow
                  key={item.key}
                  item={item}
                  last={i === group.items.length - 1}
                  tender={tenders && item.tenderId ? { id: item.tenderId, ...tenders[item.tenderId] } : undefined}
                />
              ))}
            </ol>
          </section>
        ))}
      </div>

      {truncated && (
        <p className="mt-8 text-xs text-muted-foreground">Showing the latest {limit ?? items.length} changes.</p>
      )}
    </div>
  );
}

type TenderLine = { id: string; reference_no?: string; title?: string };

function FeedRow({ item, last, tender }: { item: FeedItem; last: boolean; tender?: TenderLine }) {
  const Icon = KIND_ICONS[item.kind];
  const target = item.status ? (
    <StatusBadge status={item.status} className="align-middle" />
  ) : item.target ? (
    item.href ? (
      <Link href={item.href} className="font-medium text-foreground underline-offset-2 hover:underline">
        {item.target}
      </Link>
    ) : (
      <span className="font-medium text-foreground">{item.target}</span>
    )
  ) : null;

  return (
    <li className="relative flex gap-3">
      {/* The line that joins the icons of one day */}
      {!last && <span aria-hidden className="absolute top-8 bottom-[-1.25rem] left-3.5 w-px bg-border" />}

      <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full border bg-background">
        <Icon className="size-3.5 text-muted-foreground" />
      </span>

      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex flex-col gap-x-4 sm:flex-row sm:items-baseline sm:justify-between">
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{actorName(item)}</span> {item.verb}
            {target && <> {target}</>}
            {item.suffix}
          </p>
          <time
            dateTime={item.at}
            title={formatDateTime(item.at)}
            className="shrink-0 text-xs tabular-nums text-muted-foreground"
          >
            {item.time}
          </time>
        </div>

        {item.lines && item.lines.length > 0 && (
          <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
            {item.lines.map((line) => (
              <li key={line} className="break-words">{line}</li>
            ))}
          </ul>
        )}

        {item.quote && (
          <p className="mt-1.5 border-l-2 pl-3 text-sm break-words whitespace-pre-wrap text-foreground/80">{item.quote}</p>
        )}

        {/* All-tenders page: which tender this was on */}
        {tender?.reference_no && (
          <Link
            href={`/tenders/${tender.id}?tab=activity`}
            className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <span className="shrink-0 font-medium tabular-nums">{tender.reference_no}</span>
            <span className="truncate">{tender.title}</span>
          </Link>
        )}
      </div>
    </li>
  );
}
