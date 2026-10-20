// =====================================================================
//  components/tenders/tender-filter-panel.tsx                Step 6.3
//  The "Filters" button above the tender list and the panel it opens:
//    Owner · Client · Category · Priority · Deadline · Value from–to ·
//    Sort
//  "Apply" puts the choices in the URL (see lib/tender-filters.ts);
//  "Clear all" removes them. The search text and tab are kept.
// =====================================================================
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  activeFilterCount,
  DUE_LABELS,
  EMPTY_FILTERS,
  SORT_LABELS,
  tendersUrl,
  type DueFilter,
  type PriorityKey,
  type SortKey,
  type TenderFilters,
} from "@/lib/tender-filters";

type Props = {
  view: string;
  q: string;
  filters: TenderFilters;
  owners: { id: string; name: string }[];
  clients: string[];
  categories: string[];
  meId: string;
};

// Base UI Select can't use "" as a value, so "any" means "no filter"
const ANY = "any";

export function TenderFilterPanel({ view, q, filters, owners, clients, categories, meId }: Props) {
  const router = useRouter();
  const count = activeFilterCount(filters);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<TenderFilters>(filters);
  const [minText, setMinText] = useState(filters.min?.toString() ?? "");
  const [maxText, setMaxText] = useState(filters.max?.toString() ?? "");

  // Re-open with the filters currently in the URL
  function toggle() {
    if (!open) {
      setDraft(filters);
      setMinText(filters.min?.toString() ?? "");
      setMaxText(filters.max?.toString() ?? "");
    }
    setOpen(!open);
  }

  function apply(event: React.FormEvent) {
    event.preventDefault();
    const num = (t: string) => {
      const n = Number(t.replace(/[\s,]/g, ""));
      return t.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : null;
    };
    let min = num(minText);
    let max = num(maxText);
    if (min !== null && max !== null && min > max) [min, max] = [max, min];
    setOpen(false);
    router.push(tendersUrl(view, q, { ...draft, min, max }));
  }

  function clearAll() {
    setOpen(false);
    router.push(tendersUrl(view, q, EMPTY_FILTERS));
  }

  // Labels for the closed dropdowns (Base UI shows these, not raw values)
  const ownerItems: Record<string, string> = { [ANY]: "Anyone", me: "Me" };
  for (const o of owners) if (o.id !== meId) ownerItems[o.id] = o.name;
  const clientItems: Record<string, string> = { [ANY]: "Any client", ...Object.fromEntries(clients.map((c) => [c, c])) };
  const categoryItems: Record<string, string> = { [ANY]: "Any category", ...Object.fromEntries(categories.map((c) => [c, c])) };
  const priorityItems: Record<string, string> = { [ANY]: "Any priority", high: "High", medium: "Medium", low: "Low" };
  const dueItems: Record<string, string> = { [ANY]: "Any deadline", ...DUE_LABELS };
  // Default = the tab's normal order (Open: deadline; others: recently updated)
  const sortItems: Record<string, string> = { [ANY]: "Default order", ...SORT_LABELS };

  // One labelled dropdown
  const pick = (id: string, label: string, items: Record<string, string>, value: string | null, onChange: (v: string | null) => void) => (
    <div className="space-y-1.5">
      <Label id={`${id}-label`}>{label}</Label>
      <Select items={items} value={value && value in items ? value : ANY} onValueChange={(v) => typeof v === "string" && onChange(v === ANY ? null : v)}>
        <SelectTrigger aria-labelledby={`${id}-label`} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(items).map(([v, l]) => (
            <SelectItem key={v} value={v}>{l}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <>
      <Button type="button" variant="outline" aria-expanded={open} aria-controls="tender-filters" onClick={toggle}>
        <SlidersHorizontal className="size-4" aria-hidden />
        Filters
        {count > 0 && (
          <span className="rounded-full bg-primary px-1.5 text-xs font-medium tabular-nums text-primary-foreground">{count}</span>
        )}
      </Button>

      {open && (
        <form
          id="tender-filters"
          onSubmit={apply}
          aria-label="Filters"
          // Full width under the toolbar row (the toolbar wraps it)
          className="order-last basis-full rounded-lg border bg-background p-4"
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {pick("f-owner", "Owner", ownerItems, draft.owner, (v) => setDraft({ ...draft, owner: v }))}
            {pick("f-client", "Client", clientItems, draft.client, (v) => setDraft({ ...draft, client: v }))}
            {pick("f-category", "Category", categoryItems, draft.category, (v) => setDraft({ ...draft, category: v }))}
            {pick("f-priority", "Priority", priorityItems, draft.priority, (v) => setDraft({ ...draft, priority: v as PriorityKey | null }))}
            {pick("f-due", "Deadline", dueItems, draft.due, (v) => setDraft({ ...draft, due: v as DueFilter | null }))}

            <div className="space-y-1.5">
              <Label htmlFor="f-min">Value from</Label>
              <Input id="f-min" inputMode="numeric" placeholder="e.g. 50,000" value={minText} onChange={(e) => setMinText(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-max">Value up to</Label>
              <Input id="f-max" inputMode="numeric" placeholder="e.g. 250,000" value={maxText} onChange={(e) => setMaxText(e.target.value)} />
            </div>

            {pick("f-sort", "Sort by", sortItems, draft.sort, (v) => setDraft({ ...draft, sort: v as SortKey | null }))}
          </div>

          <p className="mt-3 text-xs text-muted-foreground">Value compares the estimated value as a number, whatever the currency.</p>

          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" onClick={clearAll} className={cn(count === 0 && !filters.sort && "hidden")}>
              Clear all
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Apply filters</Button>
          </div>
        </form>
      )}
    </>
  );
}
