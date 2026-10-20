// =====================================================================
//  components/tenders/tender-list.tsx
//  The list of tenders.
//    - Desktop (md and up): a table
//    - Phones: one card per tender, the whole card is a link
//  Pure display: the page fetches the rows and passes them in.
//
//  STEP 9.1 CHANGE: the table now fits a 1024 px laptop (with sidebar)
//  and a 768 px tablet without hiding columns off to the right:
//    • the Tender column takes the space that's left and shortens long
//      titles with "…" (w-full + max-w-0 is the usual table trick)
//    • below 1280 px (xl) the Owner column shows just the initials;
//      the full name is still read out by screen readers and shown when
//      you hover the initials
// =====================================================================

import Link from "next/link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusBadge } from "@/components/tenders/status-badge";
import { Deadline } from "@/components/tenders/deadline";
import { getInitials } from "@/lib/roles";
import { formatMoney, type TenderStatus } from "@/lib/tenders";

// One row as returned by the query in app/(app)/tenders/page.tsx
export type TenderListItem = {
  id: string;
  reference_no: string;
  title: string;
  client_name: string;
  status: TenderStatus;
  priority: "low" | "medium" | "high";
  estimated_value: number | null;
  currency: string;
  submission_deadline: string | null;
  owner: { id: string; full_name: string; email: string } | null;
};

export function TenderList({ tenders }: { tenders: TenderListItem[] }) {
  return (
    <>
      {/* ---------- Desktop table ---------- */}
      <div className="hidden overflow-hidden rounded-lg border bg-background md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Tender</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Deadline</TableHead>
              <TableHead className="text-right">Value</TableHead>
              <TableHead className="pr-4">Owner</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tenders.map((t) => (
              <TableRow key={t.id} className="hover:bg-muted/40">
                <TableCell className="w-full max-w-0 py-3 pl-4">
                  <Link
                    href={`/tenders/${t.id}`}
                    className="block truncate font-medium text-foreground underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                  >
                    {t.title}
                  </Link>
                  <TenderMeta tender={t} />
                </TableCell>
                <TableCell>
                  <StatusBadge status={t.status} />
                </TableCell>
                <TableCell>
                  <Deadline deadline={t.submission_deadline} status={t.status} />
                </TableCell>
                <TableCell className="text-right text-sm tabular-nums">
                  {formatMoney(t.estimated_value, t.currency) ?? <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell className="pr-4">
                  <Owner owner={t.owner} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* ---------- Phone cards ---------- */}
      <ul className="space-y-3 md:hidden">
        {tenders.map((t) => (
          <li key={t.id}>
            <Link
              href={`/tenders/${t.id}`}
              className="block rounded-lg border bg-background p-4 outline-none active:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium leading-snug">{t.title}</p>
                  <TenderMeta tender={t} />
                </div>
                <StatusBadge status={t.status} className="shrink-0" />
              </div>
              <div className="mt-3 flex items-end justify-between gap-3">
                <Deadline deadline={t.submission_deadline} status={t.status} />
                <span className="text-sm tabular-nums">{formatMoney(t.estimated_value, t.currency)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

// Reference number + client (+ "High priority" when it applies)
function TenderMeta({ tender }: { tender: TenderListItem }) {
  return (
    <p className="mt-0.5 flex min-w-0 flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
      <span className="tabular-nums">{tender.reference_no}</span>
      <span className="truncate">{tender.client_name}</span>
      {tender.priority === "high" && <span className="font-medium text-foreground">High priority</span>}
    </p>
  );
}

// Small avatar + name of the tender owner.
// Step 9.1: below xl (1280 px) only the initials show; the name stays
// available to screen readers (sr-only) and as a hover tooltip (title).
function Owner({ owner }: { owner: TenderListItem["owner"] }) {
  if (!owner) {
    return (
      <span className="text-sm text-muted-foreground">
        <span className="xl:hidden" aria-hidden>—</span>
        <span className="sr-only xl:not-sr-only">Unassigned</span>
      </span>
    );
  }
  const name = owner.full_name || owner.email;
  return (
    <span className="flex min-w-0 items-center gap-2" title={name}>
      <span
        aria-hidden
        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-[10px] font-semibold text-secondary-foreground"
      >
        {getInitials(owner.full_name, owner.email)}
      </span>
      <span className="sr-only text-sm xl:not-sr-only xl:truncate">{name}</span>
    </span>
  );
}
