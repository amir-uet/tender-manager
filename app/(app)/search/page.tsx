// =====================================================================
//  app/(app)/search/page.tsx            URL: /search?q=...    Step 6.4
//  Search everything: tenders, tasks, documents and comments.
//  Opened from the search box in the top bar (or the magnifier on
//  phones). Every signed-in user can search — results only include
//  what they're allowed to read (RLS).
// =====================================================================

import type { Metadata } from "next";
import { Search } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { SearchResults } from "@/components/search/search-results";
import { searchEverything } from "@/lib/search";
import { cleanSearch } from "@/lib/tenders";

export const metadata: Metadata = { title: "Search" };

type Props = { searchParams: Promise<{ q?: string | string[] }> };

export default async function SearchPage({ searchParams }: Props) {
  await requireProfile();
  const params = await searchParams;
  const q = cleanSearch(Array.isArray(params.q) ? params.q[0] : params.q);
  const tooShort = q.length > 0 && q.replace(/\s/g, "").length < 2;

  const results = q && !tooShort ? await searchEverything(await createClient(), q) : null;

  return (
    <>
      <PageHeader title="Search" description="Tenders, tasks, documents and comments in one place." />

      {/* Search box (also the only one on phones) */}
      <form action="/search" method="get" role="search" className="mb-6 flex max-w-2xl gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            name="q"
            defaultValue={q}
            autoFocus={!q}
            placeholder="e.g. nordic proposal"
            aria-label="Search everything"
            className="h-10 w-full rounded-md border border-input bg-background pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <Button type="submit" className="h-10">Search</Button>
      </form>

      {!q ? (
        <Hint>
          Searches tender titles, clients, references and descriptions, task names, document names and comments.
          Every word you type must appear; parts of words work too (“logis” finds “Logistics”).
        </Hint>
      ) : tooShort ? (
        <Hint>Type at least 2 letters.</Hint>
      ) : results && results.total === 0 ? (
        <div className="rounded-lg border border-dashed bg-background px-6 py-12 text-center">
          <p className="font-medium">Nothing matches “{q}”</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">Check the spelling, or use fewer words — every word must appear.</p>
        </div>
      ) : results ? (
        <>
          <p className="mb-4 text-sm text-muted-foreground" aria-live="polite">
            {results.total} {results.total === 1 ? "result" : "results"} for “{q}”
          </p>
          <SearchResults results={results} q={q} />
        </>
      ) : null}
    </>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="max-w-2xl text-sm text-muted-foreground">{children}</p>;
}
