// =====================================================================
//  components/tenders/saved-filters.tsx                      Step 6.5
//  "Saved filters" row above the tender list:
//
//    🔖 Saved filters  [My overdue bids ×] [Rhine bids ×]  + Save these filters
//
//    • Click a name     → opens that tab + search + filters
//    • The one you're looking at is highlighted
//    • ×                → deletes it (with "Undo" in the message)
//    • Save these filters → asks for a name (same name = update)
//
//  STEP 9.1 CHANGE: pills are 28 px tall; the × has its own 28 px target.
// =====================================================================
"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteFilter, saveFilter } from "@/app/(app)/tenders/saved-filter-actions";
import type { SavedParams } from "@/lib/saved-filters";

type Props = {
  saved: { id: string; name: string; href: string }[];
  currentHref: string;          // this page's URL, in the same form as `href`
  currentParams: SavedParams;   // what "Save" would store
  summary: string;              // e.g. "All · “nordic” · Owner: me · Overdue"
};

export function SavedFilters({ saved, currentHref, currentParams, summary }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const hasSomething = Object.keys(currentParams).length > 0;
  const alreadySaved = saved.some((s) => s.href === currentHref);
  const canSave = hasSomething && !alreadySaved;
  if (saved.length === 0 && !canSave) return null; // nothing to show yet

  function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await saveFilter({ name, params: currentParams });
      if (result.ok) {
        toast.success(result.message);
        setOpen(false);
        setName("");
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      const result = await deleteFilter(id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      router.refresh();
      toast.success(`“${result.name}” deleted.`, {
        action: {
          label: "Undo",
          onClick: async () => {
            const again = await saveFilter({ name: result.name, params: result.params });
            if (again.ok) router.refresh();
            else toast.error(again.error);
          },
        },
      });
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Saved filters" role="group">
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <Bookmark className="size-3.5" aria-hidden />
        Saved filters
      </span>

      {saved.map((s) => {
        const active = s.href === currentHref;
        return (
          <span
            key={s.id}
            className={cn(
              "inline-flex items-center rounded-full border text-xs",
              active ? "border-primary bg-primary text-primary-foreground" : "bg-background text-foreground hover:border-primary/40"
            )}
          >
            {/* Step 9.1: pill 28 px tall; the × is its own 28 × 28 px target */}
            <Link href={s.href} aria-current={active ? "true" : undefined} className="flex min-h-7 items-center pl-3 pr-0.5 font-medium">
              {s.name}
            </Link>
            <button
              type="button"
              disabled={isPending}
              onClick={() => remove(s.id)}
              aria-label={`Delete saved filter ${s.name}`}
              className={cn("flex size-7 items-center justify-center rounded-full", active ? "text-primary-foreground/80 hover:text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </span>
        );
      })}

      {canSave && (
        <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setOpen(true)}>
          <Plus className="size-3.5" aria-hidden />
          Save these filters
        </Button>
      )}

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (isPending) return;
          setOpen(next);
          if (!next) setError(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <form onSubmit={save} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Save these filters</DialogTitle>
              <DialogDescription>
                Open this list again with one click. Only you see your saved filters.
              </DialogDescription>
            </DialogHeader>

            <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">{summary}</p>

            <div className="space-y-2">
              <Label htmlFor="saved-name">Name</Label>
              <Input
                id="saved-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. My overdue bids"
                maxLength={60}
                autoFocus
                required
              />
              <p className="text-xs text-muted-foreground">Using a name you already have updates that one.</p>
            </div>

            {error && (
              <p role="alert" className="text-sm text-destructive">{error}</p>
            )}

            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" disabled={isPending} />}>Cancel</DialogClose>
              <Button type="submit" disabled={isPending || name.trim().length < 2}>
                {isPending ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
