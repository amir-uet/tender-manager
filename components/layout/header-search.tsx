// =====================================================================
//  components/layout/header-search.tsx                       Step 6.4
//  Search box in the top bar of every page → /search?q=...
//    Desktop  a search field; press "/" anywhere to jump into it
//    Phones   a magnifier button that opens the Search page
// =====================================================================
"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export function HeaderSearch() {
  const inputRef = useRef<HTMLInputElement>(null);

  // "/" focuses the search box, unless you're already typing somewhere
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      const typing = t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
      if (typing || !inputRef.current || inputRef.current.offsetParent === null) return; // hidden on phones
      e.preventDefault();
      inputRef.current.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      {/* Desktop: the field itself (a normal GET form, works without JavaScript) */}
      <form action="/search" method="get" role="search" className="relative hidden w-full max-w-sm md:block">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          ref={inputRef}
          type="search"
          name="q"
          placeholder="Search everything"
          aria-label="Search tenders, tasks, documents and comments"
          className="h-9 w-full rounded-md border border-input bg-background pr-9 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        />
        <kbd
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded border bg-muted px-1.5 font-sans text-[11px] text-muted-foreground"
        >
          /
        </kbd>
      </form>

      {/* Phones: a button to the Search page */}
      <Link href="/search" aria-label="Search" className={buttonVariants({ variant: "ghost", size: "icon", className: "md:hidden" })}>
        <Search className="size-5" aria-hidden />
      </Link>
    </>
  );
}
