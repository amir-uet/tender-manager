// =====================================================================
//  app/(auth)/reset-password/reset-form.tsx
//  Email field + "Send reset link". After sending, the form is replaced
//  by a "Check your email" message.
// =====================================================================
"use client";

import { useActionState } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestPasswordReset, type ResetState } from "./actions";

export function ResetForm() {
  const [state, action, pending] = useActionState<ResetState, FormData>(
    requestPasswordReset,
    { status: "idle" }
  );

  // ---- Sent: show confirmation instead of the form ------------------
  if (state.status === "sent") {
    return (
      <div className="space-y-4">
        <div className="flex gap-3 rounded-md border bg-muted/50 p-3 text-sm">
          <MailCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <p>
            If <span className="font-medium">{state.email}</span> has an account, a reset link is
            on its way. Check your inbox and spam folder.
          </p>
        </div>
        <Link href="/login" className="block text-center text-sm font-medium text-primary hover:underline">
          Back to sign in
        </Link>
      </div>
    );
  }

  // ---- Form ----------------------------------------------------------
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          required
        />
      </div>

      {state.status === "error" && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Sending..." : "Send reset link"}
      </Button>

      <Link href="/login" className="block text-center text-sm text-muted-foreground hover:text-foreground">
        Back to sign in
      </Link>
    </form>
  );
}
