// =====================================================================
//  components/admin/resend-invite-button.tsx
//  Shown next to people who were invited but haven't accepted yet.
//  Sends the same invitation email again (e.g. it went to spam, or the
//  link expired).
// =====================================================================
"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { resendInvite } from "@/app/(app)/admin/users/actions";

export function ResendInviteButton({ userId }: { userId: string }) {
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const result = await resendInvite(userId);
          if (result.ok) toast.success(result.message);
          else toast.error(result.error);
        })
      }
    >
      {isPending ? "Sending..." : "Resend invite"}
    </Button>
  );
}
