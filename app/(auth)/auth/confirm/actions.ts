// =====================================================================
//  app/(auth)/auth/confirm/actions.ts
//  Runs when the person presses "Accept invitation" (or "Continue" on
//  a password-reset link). Exchanges the one-time token from the email
//  for a signed-in session, then sends them on to choose a password.
// =====================================================================
"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-next";

export type ConfirmState = { error?: string };

const ConfirmSchema = z.object({
  tokenHash: z.string().min(10),
  type: z.enum(["invite", "recovery"]),
  next: z.string().optional(),
});

// Messages per link type when the token is expired or already used
const EXPIRED: Record<"invite" | "recovery", string> = {
  invite: "This invitation link has expired or was already used. Ask your admin to resend the invite.",
  recovery: "This reset link has expired or was already used. Request a new one from the sign-in page.",
};

export async function confirmToken(
  _prev: ConfirmState,
  formData: FormData
): Promise<ConfirmState> {
  const parsed = ConfirmSchema.safeParse({
    tokenHash: formData.get("tokenHash"),
    type: formData.get("type"),
    next: formData.get("next") || undefined,
  });
  if (!parsed.success) {
    return { error: "This link is incomplete. Open it again from your email." };
  }
  const { tokenHash, type, next } = parsed.data;

  // Checks the token with Supabase and, if valid, sets the session cookie
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) {
    return { error: EXPIRED[type] };
  }

  // Only pages on THIS site, never another website — see lib/safe-next.ts
  // (open-redirect protection, tightened in Step 7.1)
  redirect(safeNextPath(next, "/set-password"));
}
