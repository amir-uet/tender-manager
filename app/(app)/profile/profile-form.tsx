// =====================================================================
//  app/(app)/profile/profile-form.tsx
//  "Your details" card: editable name, read-only email and role, and
//  the email checkbox (daily reminders + @mention emails, Step 5.1).
//
//  onSubmit + transition (not <form action>) so the fields keep what
//  the user typed if saving fails.
// =====================================================================
"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROLE_LABELS, type UserRole } from "@/lib/roles";
import { updateProfile } from "./actions";

type Props = {
  fullName: string;
  email: string;
  role: UserRole;
  notifyEmail: boolean;
};

export function ProfileForm({ fullName, email, role, notifyEmail }: Props) {
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await updateProfile({
        fullName: String(form.get("fullName") ?? ""),
        notifyEmail: form.get("notifyEmail") === "on", // checkbox sends "on" when ticked
      });
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Width limit on the wrapper (not the input) keeps the label above the field */}
      <div className="max-w-sm space-y-2">
        <Label htmlFor="fullName">Full name</Label>
        <Input
          id="fullName"
          name="fullName"
          defaultValue={fullName}
          autoComplete="name"
          required
        />
      </div>

      {/* Read-only facts: changed by an admin, not here */}
      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Email</dt>
          <dd className="mt-1 break-all font-medium">{email}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Role</dt>
          <dd className="mt-1 font-medium">{ROLE_LABELS[role]}</dd>
        </div>
      </dl>

      {/* Native checkbox, tinted with the brand colour */}
      <label className="flex max-w-md items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="notifyEmail"
          defaultChecked={notifyEmail}
          className="mt-0.5 size-4 shrink-0 accent-primary"
        />
        <span>
          <span className="font-medium">Email me reminders and mentions</span>
          <span className="block text-muted-foreground">
            Tender deadlines, tasks due soon, and when someone @mentions you in a comment. In-app
            notifications always stay on.
          </span>
        </span>
      </label>

      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving..." : "Save changes"}
      </Button>
    </form>
  );
}
