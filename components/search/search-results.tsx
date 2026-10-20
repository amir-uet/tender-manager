// =====================================================================
//  components/search/search-results.tsx                      Step 6.4
//  The grouped results on the Search page:
//    Tenders · Tasks · Documents · Comments
//  Matching words are highlighted; long text (descriptions, comments)
//  is cut to a short piece around the first match.
// =====================================================================

import Link from "next/link";
import { CheckSquare, FileText, FolderOpen, MessageSquare, type LucideIcon } from "lucide-react";
import { StatusBadge } from "@/components/tenders/status-badge";
import { CATEGORY_LABELS, type DocumentCategory } from "@/lib/documents";
import { formatDate, formatDay } from "@/lib/dates";
import {
  excerpt,
  highlightParts,
  mentionsAny,
  type Group,
  type SearchResults as Results,
} from "@/lib/search";

// Text with the search words marked
function Highlight({ text, words }: { text: string; words: string[] }) {
  return (
    <>
      {highlightParts(text, words).map((p, i) =>
        p.hit ? (
          <mark key={i} className="rounded-sm bg-primary/15 px-0.5 text-foreground">{p.text}</mark>
        ) : (
          <span key={i}>{p.text}</span>
        )
      )}
    </>
  );
}

// "TND-2026-001 · ERP Implementation for Logistics Firm"
function TenderLine({ tender }: { tender: { reference_no: string; title: string } }) {
  return (
    <span className="min-w-0 truncate">
      <span className="tabular-nums">{tender.reference_no}</span> · {tender.title}
    </span>
  );
}

// One group: heading with count, the items, and a note if there are more
function Section<T>({
  title,
  icon: Icon,
  group,
  more,
  children,
}: {
  title: string;
  icon: LucideIcon;
  group: Group<T>;
  more?: React.ReactNode;
  children: (item: T) => React.ReactNode;
}) {
  if (group.items.length === 0) return null;
  const id = `results-${title.toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="overflow-hidden rounded-lg border bg-background">
      <h2 id={id} className="flex items-center gap-2 border-b px-5 py-3 text-base font-semibold">
        <Icon className="size-4 text-muted-foreground" aria-hidden />
        {title}
        <span className="text-sm font-normal tabular-nums text-muted-foreground">
          {group.items.length}
          {group.more && "+"}
        </span>
      </h2>
      <ul className="divide-y">{group.items.map((item, i) => <li key={i} className="px-5 py-3">{children(item)}</li>)}</ul>
      {group.more && <div className="border-t px-5 py-2.5 text-xs text-muted-foreground">{more ?? "Showing the first 10. Add a word to narrow it down."}</div>}
    </section>
  );
}

export function SearchResults({ results, q }: { results: Results; q: string }) {
  const w = results.words;

  return (
    <div className="space-y-6">
      {/* ---------- Tenders ---------- */}
      <Section
        title="Tenders"
        icon={FolderOpen}
        group={results.tenders}
        more={
          <Link href={`/tenders?view=all&q=${encodeURIComponent(q)}`} className="font-medium text-primary hover:underline">
            See all matching tenders in the Tenders list
          </Link>
        }
      >
        {(t) => (
          <>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <Link href={`/tenders/${t.id}`} className="text-sm font-medium hover:underline">
                <Highlight text={t.title} words={w} />
              </Link>
              <StatusBadge status={t.status} />
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              <span className="tabular-nums"><Highlight text={t.reference_no} words={w} /></span> · <Highlight text={t.client_name} words={w} />
            </p>
            {/* Only when the description is where a word was found */}
            {t.description && mentionsAny(t.description, w) && (
              <p className="mt-1 text-sm text-muted-foreground">
                <Highlight text={excerpt(t.description, w)} words={w} />
              </p>
            )}
          </>
        )}
      </Section>

      {/* ---------- Tasks ---------- */}
      <Section title="Tasks" icon={CheckSquare} group={results.tasks}>
        {(t) => (
          <>
            <Link href={`/tenders/${t.tender.id}?tab=tasks`} className="text-sm font-medium hover:underline">
              <Highlight text={t.title} words={w} />
            </Link>
            <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
              <TenderLine tender={t.tender} />
              <span>· {t.status === "done" ? "Done" : t.due_date ? `Due ${formatDay(t.due_date)}` : "Open"}</span>
            </p>
            {t.description && mentionsAny(t.description, w) && (
              <p className="mt-1 text-sm text-muted-foreground">
                <Highlight text={excerpt(t.description, w)} words={w} />
              </p>
            )}
          </>
        )}
      </Section>

      {/* ---------- Documents ---------- */}
      <Section title="Documents" icon={FileText} group={results.documents}>
        {(d) => (
          <>
            <Link href={`/tenders/${d.tender.id}?tab=documents`} className="text-sm font-medium hover:underline">
              <Highlight text={d.name} words={w} />
            </Link>
            <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
              <span>{CATEGORY_LABELS[d.category as DocumentCategory] ?? d.category} ·</span>
              <TenderLine tender={d.tender} />
            </p>
          </>
        )}
      </Section>

      {/* ---------- Comments ---------- */}
      <Section title="Comments" icon={MessageSquare} group={results.comments}>
        {(c) => (
          <>
            <Link href={`/tenders/${c.tender.id}?tab=comments#comment-${c.id}`} className="block text-sm hover:underline">
              <Highlight text={excerpt(c.body, w)} words={w} />
            </Link>
            <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
              <span>{c.author ? c.author.full_name || c.author.email : "Former user"}, {formatDate(c.created_at)} ·</span>
              <TenderLine tender={c.tender} />
            </p>
          </>
        )}
      </Section>
    </div>
  );
}
