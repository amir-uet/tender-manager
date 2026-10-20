// =====================================================================
//  components/admin/audit-person-filter.tsx                   Step 8.3
//  "Person" dropdown on the Audit log page: show only entries BY or
//  ABOUT one person (e.g. everything about someone who asked under
//  GDPR, or every sign-in attempt on one account). The choice lives in
//  the URL (?person=<id>), so a filtered view can be bookmarked.
// =====================================================================

"use client";

import { useRouter } from "next/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Props = {
  people: { id: string; name: string }[];
  person: string | null;    // selected person id, or null = everyone
  baseHref: string;         // the page URL without ?person=
};

export function AuditPersonFilter({ people, person, baseHref }: Props) {
  const router = useRouter();

  // Base UI shows the label from this map in the closed dropdown
  // ("" can't be a value, so "everyone" stands for no filter)
  const items: Record<string, string> = { everyone: "Everyone" };
  for (const p of people) items[p.id] = p.name;

  function choose(value: string) {
    const url = new URL(baseHref, window.location.origin);
    if (value === "everyone") url.searchParams.delete("person");
    else url.searchParams.set("person", value);
    router.push(url.pathname + url.search, { scroll: false });
  }

  return (
    <Select items={items} value={person && person in items ? person : "everyone"} onValueChange={(v) => typeof v === "string" && choose(v)}>
      <SelectTrigger aria-label="Person" className="w-56">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(items).map(([value, label]) => (
          <SelectItem key={value} value={value}>{label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
