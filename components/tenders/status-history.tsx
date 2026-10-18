// =====================================================================
//  components/tenders/status-history.tsx
//  Timeline of every status change on a tender, newest first:
//    who changed it, from what to what, when, and their note.
//  The rows are written by a database trigger, so they can't be
//  skipped or edited from the app (audit trail).
// =====================================================================

import { StatusBadge } from "@/components/tenders/status-badge";
import { formatDateTime } from "@/lib/dates";
import { STATUS_LABELS, type TenderStatus } from "@/lib/tenders";

export type StatusHistoryEntry = {
  id: number;
  from_status: TenderStatus | null; // null = the tender was created
  to_status: TenderStatus;
  note: string | null;
  changed_at: string;
  changed_by: { full_name: string; email: string } | null;
};

export function StatusHistory({ entries }: { entries: StatusHistoryEntry[] }) {
  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">No status changes recorded yet.</p>;
  }

  return (
    <ol className="relative space-y-6 border-l pl-6">
      {entries.map((e) => {
        const who = e.changed_by ? e.changed_by.full_name || e.changed_by.email : "System";
        return (
          <li key={e.id} className="relative">
            {/* Dot on the timeline line */}
            <span aria-hidden className="absolute top-1.5 -left-[1.69rem] size-2.5 rounded-full border-2 border-background bg-primary" />

            <div className="flex flex-wrap items-center gap-2 text-sm">
              {e.from_status ? (
                <>
                  <span className="text-muted-foreground">{STATUS_LABELS[e.from_status]}</span>
                  <span aria-hidden className="text-muted-foreground">to</span>
                  <StatusBadge status={e.to_status} />
                </>
              ) : (
                <>
                  <span className="text-muted-foreground">Created as</span>
                  <StatusBadge status={e.to_status} />
                </>
              )}
            </div>

            {e.note && e.from_status && (
              <p className="mt-1.5 max-w-prose whitespace-pre-wrap text-sm">{e.note}</p>
            )}

            <p className="mt-1 text-xs text-muted-foreground">
              <span className="tabular-nums">{formatDateTime(e.changed_at)}</span>, by {who}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
