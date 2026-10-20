// =====================================================================
//  components/admin/anonymise-user-dialog.tsx                 Step 8.1
//  "Anonymise Bilal Ahmed?" — the GDPR erasure confirmation.
//
//  Says plainly what changes and what stays, suggests downloading their
//  data and reassigning their tasks first, and only enables the red
//  button once the admin has typed the person's name exactly.
//  The server checks the typed name again (anonymiseUser in
//  app/(app)/admin/users/actions.ts).
// =====================================================================

"use client";

import { useState, useTransition } from "react";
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
} from "@/components/ui/dialog";
import { anonymiseUser } from "@/app/(app)/admin/users/actions";

type Props = {
  userId: string;
  userName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

// "  bilal   AHMED " matches "Bilal Ahmed" (same rule as the server)
const normalise = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export function AnonymiseUserDialog({ userId, userName, open, onOpenChange }: Props) {
  const [typed, setTyped] = useState("");
  const [isPending, startTransition] = useTransition();
  const matches = normalise(typed) === normalise(userName);

  // Start empty every time the dialog opens
  function handleOpenChange(next: boolean) {
    if (!next) setTyped("");
    onOpenChange(next);
  }

  function confirm() {
    startTransition(async () => {
      const result = await anonymiseUser(userId, typed);
      if (result.ok) {
        toast.success(result.message, { duration: 10_000 });
        handleOpenChange(false);
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Anonymise {userName}?</DialogTitle>
          <DialogDescription>
            This permanently removes their personal data from the app. It can&apos;t be undone.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div>
            <p className="font-medium">What changes</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
              <li>Their name and email become &ldquo;Former user&rdquo; everywhere.</li>
              <li>&ldquo;@{userName}&rdquo; in comments becomes &ldquo;@Former user&rdquo;.</li>
              <li>Their notifications, saved filters and reminder history are deleted.</li>
              <li>Their login is blocked for good.</li>
            </ul>
          </div>
          <div>
            <p className="font-medium">What stays</p>
            <p className="mt-1 text-muted-foreground">
              Tenders, tasks, documents, comments and history — the company&apos;s records — now shown as
              &ldquo;Former user&rdquo;.
            </p>
          </div>
          <div className="rounded-md bg-muted px-3 py-2 text-muted-foreground">
            <p>
              <span className="font-medium text-foreground">Before you start:</span> if they asked for a copy of
              their data, use <span className="font-medium text-foreground">Download personal data</span> first.
              Reassign their open tasks — otherwise they stay assigned to &ldquo;Former user&rdquo;.
            </p>
            <p className="mt-1">Their name typed as plain text (without @) in comments or descriptions isn&apos;t changed.</p>
          </div>

          <div className="space-y-1.5 pt-1">
            <Label htmlFor={`anonymise-${userId}`}>
              Type <span className="font-semibold">{userName}</span> to confirm
            </Label>
            <Input
              id={`anonymise-${userId}`}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              // Enter submits only once the name matches
              onKeyDown={(e) => {
                if (e.key === "Enter" && matches && !isPending) confirm();
              }}
            />
          </div>
        </div>

        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button variant="destructive" disabled={!matches || isPending} onClick={confirm}>
            {isPending ? "Anonymising..." : "Anonymise"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
