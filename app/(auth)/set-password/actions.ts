// =====================================================================
//  app/(auth)/set-password/actions.ts
//  Saves the password chosen on /set-password, then opens the app.
//  The person is already signed in at this point (the confirm page
//  created their session), so Supabase knows whose password to set.
//  Step 8.3: recorded in the audit log ("Set a new password").
//  Step 8.4: signs out all OTHER devices on the account.
// =====================================================================
"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { audit } from "@/lib/audit";

export type SetPasswordState = { error?: string };

const PasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "Use at least 8 characters.")
      .max(72, "Use 72 characters or fewer."), // Supabase's upper limit
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    message: "The two passwords don't match.",
    path: ["confirm"],
  });

export async function setPassword(
  _prev: SetPasswordState,
  formData: FormData
): Promise<SetPasswordState> {
  const parsed = PasswordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the password and try again." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.updateUser({ password: parsed.data.password });

  if (error) {
    switch (error.code) {
      case "same_password":
        return { error: "Choose a password different from your current one." };
      case "weak_password":
        return { error: "That password is too easy to guess. Try a longer one." };
      case "session_not_found":
      case "session_expired":
        return { error: "Your link has expired. Open the email link again." };
      default:
        console.error("setPassword failed:", error.code, error.message);
        return { error: "The password wasn't saved. Try again." };
    }
  }

  // Step 8.4: after a reset, sign out every OTHER device on this
  // account — whoever might have been using it is locked out now
  const { error: othersError } = await supabase.auth.signOut({ scope: "others" });
  if (othersError) console.error("sign out other devices failed:", othersError.message);

  await audit("password_set", { actorId: data.user.id }); // Step 8.3
  redirect("/dashboard");
}
