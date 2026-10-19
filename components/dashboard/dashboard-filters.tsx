// =====================================================================
//  components/dashboard/dashboard-filters.tsx                Step 6.1
//  Two dropdowns above the Dashboard:
//    Period  This month · This quarter · This year · Last 12 months ·
//            All time            (affects Won, Lost and Win rate)
//    Owner   Everyone · Only me · each person   (affects all tender
//            numbers and the deadline list)
//  The choice lives in the URL (?period=…&owner=…), so a filtered
//  Dashboard can be bookmarked or shared.
// =====================================================================
"use client";

import { useRouter } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DEFAULT_PERIOD, PERIODS, type DashboardPeriod } from "@/lib/dashboard";

type Props = {
  period: DashboardPeriod;
  owner: string; // "all" | "me" | person id
  owners: { id: string; name: string }[];
  meId: string;
};

export function DashboardFilters({ period, owner, owners, meId }: Props) {
  const router = useRouter();

  // Build the URL; defaults are left out to keep it short
  function go(next: { period?: DashboardPeriod; owner?: string }) {
    const p = next.period ?? period;
    const o = next.owner ?? owner;
    const params = new URLSearchParams();
    if (p !== DEFAULT_PERIOD) params.set("period", p);
    if (o !== "all") params.set("owner", o);
    const qs = params.toString();
    router.push(qs ? `/dashboard?${qs}` : "/dashboard", { scroll: false });
  }

  // Labels for the closed dropdowns (Base UI shows these, not raw values)
  const periodItems = Object.fromEntries(PERIODS.map((p) => [p.key, p.label]));
  const ownerItems: Record<string, string> = { all: "Everyone", me: "Only me" };
  for (const o of owners) if (o.id !== meId) ownerItems[o.id] = o.name;

  return (
    <div className="flex flex-wrap gap-2">
      <Select items={periodItems} value={period} onValueChange={(v) => typeof v === "string" && go({ period: v as DashboardPeriod })}>
        <SelectTrigger aria-label="Period" className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PERIODS.map((p) => (
            <SelectItem key={p.key} value={p.key}>{p.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select items={ownerItems} value={owner in ownerItems ? owner : "all"} onValueChange={(v) => typeof v === "string" && go({ owner: v })}>
        <SelectTrigger aria-label="Owner" className="w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(ownerItems).map(([value, label]) => (
            <SelectItem key={value} value={value}>{label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
