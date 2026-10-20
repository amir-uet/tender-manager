// =====================================================================
//  app/(auth)/reset-password/actions.ts
//  Sends the "Reset your password" email.
//
//  The email's link is built by the "Reset password" template in
//  Supabase and points to /auth/confirm?type=recovery (the same confirm
//  page invitations use), then on to /set-password.
//
//  Privacy: we ALWAYS say "if an account exists, we've sent a link", so
//  nobody can use this form to find out who has an account.
//
//  Step 8.3: each request is recorded in the audit log (the account it
//  was for, if one exists — the typed address itself is not stored).
// =====================================================================
"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { audit, profileIdByEmail } from "@/lib/audit";

export type ResetState =
  | { status: "idle" }
  | { status: "sent"; email: string }
  | { status: "error"; error: string };

const EmailSchema = z.email().trim().toLowerCase();

export async function requestPasswordReset(
  _prev: ResetState,
  formData: FormData
): Promise<ResetState> {
  const parsed = EmailSchema.safeParse(formData.get("email"));
  if (!parsed.success) {
    return { status: "error", error: "Enter a valid email address." };
  }
  const email = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email);

  if (error) {
    // Supabase allows one reset email per address per minute
    if (error.status === 429 || error.code?.startsWith("over_")) {
      return { status: "error", error: "A reset email was sent recently. Wait a minute, then try again." };
    }
    console.error("resetPasswordForEmail failed:", error.code, error.message);
    return { status: "error", error: "The email couldn't be sent right now. Try again in a few minutes." };
  }

  // Audit log (Step 8.3): which account, if any — never the typed email
  await audit("password_reset_requested", { subjectUserId: await profileIdByEmail(email) });

  // Same answer whether or not the address has an account
  return { status: "sent", email };
}
