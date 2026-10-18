// =====================================================================
//  components/tenders/status-badge.tsx
//  Small label showing a tender's status.
//
//  Colour rule for the whole app: statuses use calm brand greens and
//  greys only. Red and amber are kept for DEADLINES (see deadline.tsx),
//  so they always mean "act now".
//    early stages   → outlined
//    being worked   → soft fill
//    submitted      → light green
//    won            → solid green
//    lost / closed  → grey
// =====================================================================

import { cn } from "cn";
import { STATUS_LABELS, type TenderStatus } from "@/lib/tenders";

const STATUS_STYLES: Record<TenderStatus, string> = {
  identified: "border border-border text-muted-foreground",
  qualifying: "border border-border text-foreground",
  in_progress: "bg-secondary text-secondary-foreground",
  under_review: "bg-secondary text-secondary-foreground",
  submitted: "bg-primary/10 text-primary",
  won: "bg-primary text-primary-foreground",
  lost: "bg-muted text-muted-foreground",
  cancelled: "border border-dashed border-border text-muted-foreground",
  no_bid: "border border-dashed border-border text-muted-foreground",
};

export function StatusBadge({ status, className }: { status: TenderStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium",
        STATUS_STYLES[status],
        className
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
