// =====================================================================
//  app/(app)/activity/page.tsx          URL: /activity       Step 5.3
//  Every change across ALL tenders, newest first — for admins and
//  managers who want to see what the team did today without opening
//  each tender.
//
//  100 changes per page; "Older activity" loads the next 100
//  (/activity?before=<id of the last change shown>).
//  Same sentences and filters as a tender's Activity tab, plus a line
//  saying which tender each change belongs to.
// =====================================================================

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { ActivityFeed } from "@/components/activity/activity-feed";
import { loadGlobalActivity } from "@/lib/activity-data";

export const metadata: Metadata = { title: "Activity" };

type Props = { searchParams: Promise<{ before?: string }> };

export default async function ActivityPage({ searchParams }: Props) {
  // Members and viewers are sent to the dashboard
  await requireRole(["admin", "manager"]);

  // ?before=<number>; anything else = start from the newest
  const { before: rawBefore } = await searchParams;
  const before = rawBefore && /^\d{1,15}$/.test(rawBefore) ? Number(rawBefore) : null;

  const supabase = await createClient();
  const feed = await loadGlobalActivity(supabase, before);

  return (
    <>
      <PageHeader
        title="Activity"
        description="Every change across all tenders, newest first. Recorded automatically by the database and can't be edited."
      />

      <div className="max-w-3xl">
        {before && (
          <Link href="/activity" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden />
            Back to the latest
          </Link>
        )}

        <ActivityFeed items={feed.items} dayLabels={feed.dayLabels} tenders={feed.tenders} />

        {feed.olderCursor && (
          <div className="mt-8">
            <Link href={`/activity?before=${feed.olderCursor}`} className={buttonVariants({ variant: "outline" })}>
              <ChevronDown className="size-4" aria-hidden />
              Older activity
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
