// =====================================================================
//  components/dashboard/stat-tile.tsx                        Step 6.1
//  One number on the Dashboard:   label · big value · one line of context
//
//      Open
//      4
//      2 due soon or overdue
//
//  With `href`, the whole tile is a link (e.g. to the matching tender
//  list). Big numbers use normal (proportional) digits — they read
//  tighter at large sizes than table digits.
// =====================================================================

import Link from "next/link";
import { cn } from "cn";

type Props = {
  label: string;
  value: string;
  context?: React.ReactNode;
  href?: string;
};

export function StatTile({ label, value, context, href }: Props) {
  const body = (
    <>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      {context && <div className="mt-1 text-xs text-muted-foreground">{context}</div>}
    </>
  );

  const box = "block h-full rounded-lg border bg-background p-4";
  return href ? (
    <Link
      href={href}
      className={cn(box, "outline-none transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring")}
    >
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}
