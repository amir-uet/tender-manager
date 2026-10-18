// =====================================================================
//  components/tenders/deadline.tsx
//  Shows a submission deadline with a countdown — the most important
//  piece of information in the tender list.
//
//  Only OPEN tenders get a countdown and colour:
//    overdue / today / ≤ 2 days  → red     ("2 days left", "Overdue")
//    3 – 7 days                  → amber
//    more than 7 days            → plain text
//  Submitted, won, lost etc. just show the date in grey: their deadline
//  no longer needs attention.
//
//  The words always say the urgency too, so colour is never the only
//  signal (important for colour-blind users).
// =====================================================================

import { cn } from "cn";
import { calendarDaysUntil, formatDate, formatDateTime } from "@/lib/dates";
import { isOpenStatus, type TenderStatus } from "@/lib/tenders";

type Props = {
  deadline: string | null;
  status: TenderStatus;
};

export function Deadline({ deadline, status }: Props) {
  if (!deadline) {
    return <span className="text-sm text-muted-foreground">No deadline</span>;
  }

  const date = new Date(deadline);

  // Closed or submitted: date only, no urgency
  if (!isOpenStatus(status)) {
    return <span className="text-sm tabular-nums text-muted-foreground">{formatDate(date)}</span>;
  }

  const now = new Date();
  const days = calendarDaysUntil(date, now);
  const isPast = date.getTime() < now.getTime();

  // Words for the countdown
  let label: string;
  if (isPast) label = days < 0 ? `${-days} ${-days === 1 ? "day" : "days"} overdue` : "Overdue";
  else if (days === 0) label = "Due today";
  else if (days === 1) label = "Due tomorrow";
  else label = `${days} days left`;

  // Colour band
  const tone = isPast || days <= 2 ? "urgent" : days <= 7 ? "soon" : "normal";

  return (
    <div className="space-y-0.5">
      <span
        className={cn(
          "inline-flex items-center whitespace-nowrap text-sm font-medium",
          tone === "urgent" && "rounded-md bg-red-50 px-2 py-0.5 text-red-700 ring-1 ring-red-200",
          tone === "soon" && "rounded-md bg-amber-50 px-2 py-0.5 text-amber-800 ring-1 ring-amber-200",
          tone === "normal" && "text-foreground"
        )}
      >
        {label}
      </span>
      <span className="block text-xs tabular-nums text-muted-foreground">{formatDateTime(date)}</span>
    </div>
  );
}
