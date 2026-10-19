// =====================================================================
//  components/dashboard/deadline-list.tsx                    Step 6.1
//  "Upcoming deadlines": open tenders due in the next 14 days, plus
//  any whose deadline has already passed (at the top, in red).
//  Same red / amber countdown as everywhere else in the app.
// =====================================================================

import Link from "next/link";
import { Deadline } from "@/components/tenders/deadline";
import type { DashboardTender } from "@/lib/dashboard-data";

export function DeadlineList({ tenders }: { tenders: DashboardTender[] }) {
  if (tenders.length === 0) {
    return <p className="px-5 py-8 text-center text-sm text-muted-foreground">No open tender is due in the next 14 days.</p>;
  }

  return (
    <ul className="divide-y">
      {tenders.map((t) => (
        <li key={t.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <Link href={`/tenders/${t.id}`} className="block truncate text-sm font-medium hover:underline">
              {t.title}
            </Link>
            <p className="truncate text-xs text-muted-foreground">
              <span className="tabular-nums">{t.reference_no}</span> · {t.client_name}
              {t.owner && ` · ${t.owner.full_name || t.owner.email}`}
            </p>
          </div>
          <div className="shrink-0 sm:text-right">
            <Deadline deadline={t.submission_deadline} status={t.status} />
          </div>
        </li>
      ))}
    </ul>
  );
}
