// =====================================================================
//  app/(auth)/auth/confirm/confirm-form.tsx
//  The single button on the confirm page. The token travels in hidden
//  fields and is only used when a PERSON presses the button.
// =====================================================================
"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { confirmToken, type ConfirmState } from "./actions";

type Props = {
  tokenHash: string;
  type: "invite" | "recovery";
  next?: string;
  buttonLabel: string;
};

export function ConfirmForm({ tokenHash, type, next, buttonLabel }: Props) {
  const [state, action, pending] = useActionState<ConfirmState, FormData>(confirmToken, {});

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="tokenHash" value={tokenHash} />
      <input type="hidden" name="type" value={type} />
      {next && <input type="hidden" name="next" value={next} />}

      {state.error && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Checking link..." : buttonLabel}
      </Button>
    </form>
  );
}
