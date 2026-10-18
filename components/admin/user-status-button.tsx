// =====================================================================
//  components/admin/user-status-button.tsx
//  "Deactivate" (asks for confirmation first) or "Reactivate" (instant,
//  because it is harmless) for one user on the Users page.
// =====================================================================
"use client";

import { useState, useTransition } from "react";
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
import { setUserActive } from "@/app/(app)/admin/users/actions";

type Props = {
  userId: string;
  userName: string;
  isActive: boolean;
};

export function UserStatusButton({ userId, userName, isActive }: Props) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Shared: call the server, show a toast, close the dialog on success
  function changeStatus(active: boolean) {
    startTransition(async () => {
      const result = await setUserActive(userId, active);
      if (result.ok) {
        toast.success(result.message);
        setOpen(false);
      } else {
        toast.error(result.error);
      }
    });
  }

  // ---- Deactivated user → one-click Reactivate ----------------------
  if (!isActive) {
    return (
      <Button
        variant="outline"
        size="sm"
        disabled={isPending}
        onClick={() => changeStatus(true)}
      >
        {isPending ? "Reactivating..." : "Reactivate"}
      </Button>
    );
  }

  // ---- Active user → Deactivate, with a confirmation dialog ----------
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {/* render={...} makes the dialog trigger look like our Button */}
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        Deactivate
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Deactivate {userName}?</DialogTitle>
          <DialogDescription>
            They will be signed out and can&apos;t sign in until you reactivate
            them. Their tenders, tasks and comments stay exactly as they are.
          </DialogDescription>
        </DialogHeader>

        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button
            variant="destructive"
            disabled={isPending}
            onClick={() => changeStatus(false)}
          >
            {isPending ? "Deactivating..." : "Deactivate"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
