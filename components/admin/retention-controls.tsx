// =====================================================================
//  components/admin/retention-controls.tsx                    Step 8.2
//  The interactive parts of Admin → Settings → Data retention:
//
//    <RetentionForm>       "Archive closed tenders after [5] years" + Save
//    <ArchiveNowButton>    run the rule now (asks first)
//    <RestoreTenderButton> bring one archived tender back
//
//  Each calls a Server Action (app/(app)/admin/settings/actions.ts) and
//  shows the result as a toast; the page then re-renders with fresh data.
// =====================================================================

"use client";

import { useState, useTransition } from "react";
import { Archive, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { archiveDueNow, restoreTender, saveRetentionYears } from "@/app/(app)/admin/settings/actions";
import { MAX_RETENTION_YEARS } from "@/lib/retention";

// ---------------------------------------------------------------------
// Number of years + Save
// ---------------------------------------------------------------------
export function RetentionForm({ years }: { years: number }) {
  const [value, setValue] = useState(String(years));
  const [isPending, startTransition] = useTransition();
  const changed = value.trim() !== String(years);

  function save(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const result = await saveRetentionYears(value);
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    });
  }

  return (
    <form onSubmit={save} className="flex flex-wrap items-end gap-3">
      <div className="space-y-1.5">
        <Label htmlFor="retention-years">Archive closed tenders after</Label>
        <div className="flex items-center gap-2">
          <Input
            id="retention-years"
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_RETENTION_YEARS}
            step={1}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-24 tabular-nums"
            aria-describedby="retention-years-hint"
          />
          <span className="text-sm">years</span>
        </div>
      </div>
      <Button type="submit" disabled={!changed || isPending}>
        {isPending ? "Saving..." : "Save"}
      </Button>
      <p id="retention-years-hint" className="basis-full text-xs text-muted-foreground">
        0 = never archive automatically. Up to {MAX_RETENTION_YEARS} years.
      </p>
    </form>
  );
}

// ---------------------------------------------------------------------
// "Archive these now" (with a confirmation)
// ---------------------------------------------------------------------
export function ArchiveNowButton({ count }: { count: number }) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const label = `${count} ${count === 1 ? "tender" : "tenders"}`;

  function run() {
    startTransition(async () => {
      const result = await archiveDueNow();
      if (result.ok) {
        toast.success(result.message);
        setOpen(false);
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <Archive className="size-4" aria-hidden />
        Archive now
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Archive {label} now?</DialogTitle>
          <DialogDescription>
            They disappear from the tender lists, dashboard, search and exports. Nothing is deleted — you can
            restore any of them below. (The daily job would archive them tomorrow morning anyway.)
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button disabled={isPending} onClick={run}>
            {isPending ? "Archiving..." : `Archive ${label}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------
// "Restore" one archived tender (harmless, so no confirmation)
// ---------------------------------------------------------------------
export function RestoreTenderButton({ tenderId, reference }: { tenderId: string; reference: string }) {
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={isPending}
      aria-label={`Restore ${reference}`}
      onClick={() =>
        startTransition(async () => {
          const result = await restoreTender(tenderId);
          if (result.ok) toast.success(result.message);
          else toast.error(result.error);
        })
      }
    >
      <RotateCcw className="size-4" aria-hidden />
      {isPending ? "Restoring..." : "Restore"}
    </Button>
  );
}
