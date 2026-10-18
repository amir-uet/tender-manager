// =====================================================================
//  components/tenders/change-status-dialog.tsx
//  "Change status" button + dialog on the tender detail page.
//
//  The dialog adapts to the chosen status:
//    Won / Lost   → asks for the result date (defaults to today)
//    Lost         → also asks why (optional, used in reports later)
//    Submitted    → disabled until a proposal document is uploaded
//  A note is always required; it's saved in the status history so the
//  team can see WHY things changed.
// =====================================================================
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { changeTenderStatus } from "@/app/(app)/tenders/actions";
import { StatusBadge } from "@/components/tenders/status-badge";
import {
  LOST_REASONS,
  OUTCOME_STATUSES,
  STATUS_HINTS,
  STATUS_LABELS,
  STATUS_ORDER,
  type LostReason,
  type TenderStatus,
} from "@/lib/tenders";

type Props = {
  tenderId: string;
  currentStatus: TenderStatus;
  hasProposal: boolean; // is there a "proposal" document? (needed for Submitted)
  today: string;        // "YYYY-MM-DD" in the company time zone
};

// Prompt in the note box, per target status
const NOTE_PLACEHOLDER: Partial<Record<TenderStatus, string>> = {
  qualifying: "e.g. Fits our core services, checking resources",
  in_progress: "e.g. Go decision in Monday's meeting",
  under_review: "e.g. Draft complete, sent to finance for pricing review",
  submitted: "e.g. Uploaded to the client portal, receipt #4471",
  won: "e.g. Award letter received, kick-off on 1 March",
  lost: "e.g. Feedback call: price 8% above the winner",
  cancelled: "e.g. Client withdrew the tender",
  no_bid: "e.g. Outside our capacity this quarter",
};

// "none" (not an empty string) so the dropdown can show "Not specified"
const REASON_ITEMS: Record<string, string> = { none: "Not specified", ...LOST_REASONS };

export function ChangeStatusDialog({ tenderId, currentStatus, hasProposal, today }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<TenderStatus | null>(null);
  const [reason, setReason] = useState<LostReason | "none">("none");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const options = STATUS_ORDER.filter((s) => s !== currentStatus);
  const statusItems = Object.fromEntries(options.map((s) => [s, STATUS_LABELS[s]]));
  const needsOutcome = status !== null && OUTCOME_STATUSES.includes(status);

  // Start fresh every time the dialog opens
  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setStatus(null);
      setReason("none");
      setError(null);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!status) {
      setError("Choose the new status.");
      return;
    }
    const form = new FormData(event.currentTarget);
    setError(null);

    startTransition(async () => {
      const result = await changeTenderStatus({
        tenderId,
        status,
        note: String(form.get("note") ?? ""),
        outcomeDate: needsOutcome ? String(form.get("outcomeDate") ?? "") : "",
        outcomeReason: status === "lost" && reason !== "none" ? reason : "",
      });
      if (result.ok) {
        toast.success(`Status changed to ${STATUS_LABELS[status]}.`);
        setOpen(false);
        router.refresh(); // reload the page data (badge, history)
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button />}>
        <ArrowRightLeft className="size-4" aria-hidden />
        Change status
      </DialogTrigger>

      <DialogContent className="sm:max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>Change status</DialogTitle>
            <DialogDescription className="flex flex-wrap items-center gap-2">
              Currently <StatusBadge status={currentStatus} />
            </DialogDescription>
          </DialogHeader>

          {/* New status */}
          <div className="space-y-2">
            <Label id="status-label">New status</Label>
            <Select
              items={statusItems}
              value={status}
              onValueChange={(v) => {
                if (typeof v === "string") setStatus(v as TenderStatus);
                setError(null);
              }}
            >
              <SelectTrigger aria-labelledby="status-label" className="w-full">
                <SelectValue placeholder="Choose a status" />
              </SelectTrigger>
              <SelectContent>
                {options.map((s) => (
                  <SelectItem key={s} value={s} disabled={s === "submitted" && !hasProposal}>
                    {STATUS_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {status
                ? STATUS_HINTS[status]
                : !hasProposal && currentStatus !== "submitted"
                  ? "Submitted becomes available once a proposal document is uploaded."
                  : "The change and your note are saved in the tender's history."}
            </p>
          </div>

          {/* Result details for Won / Lost */}
          {needsOutcome && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="outcomeDate">Result announced on</Label>
                <Input id="outcomeDate" name="outcomeDate" type="date" defaultValue={today} max={today} required />
              </div>
              {status === "lost" && (
                <div className="space-y-2">
                  <Label id="reason-label">Main reason</Label>
                  <Select items={REASON_ITEMS} value={reason} onValueChange={(v) => setReason((v ?? "none") as LostReason | "none")}>
                    <SelectTrigger aria-labelledby="reason-label" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(REASON_ITEMS).map(([key, label]) => (
                        <SelectItem key={key} value={key}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}

          {/* Note (required) */}
          <div className="space-y-2">
            <Label htmlFor="note">Note</Label>
            <Textarea
              id="note"
              name="note"
              rows={3}
              required
              minLength={3}
              maxLength={1000}
              placeholder={(status && NOTE_PLACEHOLDER[status]) || "Why is the status changing?"}
            />
          </div>

          {error && (
            <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" disabled={isPending || !status}>
              {isPending ? "Saving..." : "Change status"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
