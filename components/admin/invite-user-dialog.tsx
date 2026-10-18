// =====================================================================
//  components/admin/invite-user-dialog.tsx
//  "Invite person" button on the Users page. Opens a small form:
//  email, full name, role → sends the invitation email.
//
//  We handle submit ourselves (onSubmit + preventDefault) instead of
//  <form action>, because React 19 clears a form after an action runs —
//  and on an error the admin should NOT have to retype everything.
// =====================================================================
"use client";

import { useState, useTransition } from "react";
import { UserPlus } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { inviteUser } from "@/app/(app)/admin/users/actions";
import { isUserRole, ROLE_DESCRIPTIONS, ROLE_LABELS, ROLE_ORDER, type UserRole } from "@/lib/roles";

export function InviteUserDialog() {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<UserRole>("member"); // most common choice
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Reset the form each time the dialog opens
  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setRole("member");
      setError(null);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);

    startTransition(async () => {
      const result = await inviteUser({
        email: String(form.get("email") ?? ""),
        fullName: String(form.get("fullName") ?? ""),
        role,
      });
      if (result.ok) {
        toast.success(result.message);
        setOpen(false);
      } else {
        setError(result.error); // shown inside the dialog, form kept
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button />}>
        <UserPlus className="size-4" aria-hidden />
        Invite person
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>Invite a person</DialogTitle>
            <DialogDescription>
              They&apos;ll get an email with a link to choose their password.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="invite-email">Work email</Label>
            <Input
              id="invite-email"
              name="email"
              type="email"
              autoComplete="off"
              placeholder="name@company.com"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="invite-name">Full name</Label>
            <Input id="invite-name" name="fullName" autoComplete="off" required />
          </div>

          <div className="space-y-2">
            <Label id="invite-role-label">Role</Label>
            <Select
              items={ROLE_LABELS}
              value={role}
              onValueChange={(v) => isUserRole(v) && setRole(v)}
            >
              <SelectTrigger aria-labelledby="invite-role-label" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLE_ORDER.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {/* Explain the chosen role right under the dropdown */}
            <p className="text-xs text-muted-foreground">{ROLE_DESCRIPTIONS[role]}</p>
          </div>

          {error && (
            <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Sending..." : "Send invitation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
