// =====================================================================
//  app/(app)/profile/actions.ts
//  Server Actions for the Profile page:
//    - updateProfile    name + email-reminder preference
//    - changePassword   asks for the CURRENT password first, so nobody
//                       can change it on a computer left signed in
//
//  Every user may only edit THEIR OWN row. The database enforces this
//  too: the RLS policy "profiles: edit own (not role)" blocks changing
//  your own role or active status.
//
//  Step 8.3: a password change is recorded in the audit log.
//  Step 8.4: changing the password signs out all OTHER devices.
// =====================================================================
"use server";

import { revalidatePath } from "next/cache";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { audit } from "@/lib/audit";

export type ActionResult =
  | { ok: true; message: string }
  | { ok: false; error: string };

// ---------------------------------------------------------------------
// Name + reminder preference
// ---------------------------------------------------------------------
const ProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter your full name.")
    .max(100, "Keep your name under 100 characters."),
  notifyEmail: z.boolean(),
});

export async function updateProfile(input: {
  fullName: string;
  notifyEmail: boolean;
}): Promise<ActionResult> {
  const me = await requireProfile();

  const parsed = ProfileSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName, notify_email: parsed.data.notifyEmail })
    .eq("id", me.id);

  if (error) {
    console.error("updateProfile failed:", error.message);
    return { ok: false, error: "Your changes weren't saved. Try again." };
  }

  // "layout" refreshes the header too, so the new name shows everywhere
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile saved." };
}

// ---------------------------------------------------------------------
// Change password (signed-in user)
// ---------------------------------------------------------------------
const PasswordSchema = z
  .object({
    current: z.string().min(1, "Enter your current password."),
    password: z
      .string()
      .min(8, "Use at least 8 characters for the new password.")
      .max(72, "Use 72 characters or fewer."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    message: "The two new passwords don't match.",
    path: ["confirm"],
  });

export async function changePassword(input: {
  current: string;
  password: string;
  confirm: string;
}): Promise<ActionResult> {
  const me = await requireProfile();

  const parsed = PasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  // 1. Check the current password with a separate, throw-away client.
  //    It keeps nothing in cookies, so the user's real session is untouched.
  const verifier = createPlainClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
  const { error: signInError } = await verifier.auth.signInWithPassword({
    email: me.email,
    password: parsed.data.current,
  });
  if (signInError) {
    return { ok: false, error: "Your current password is incorrect." };
  }
  // End ONLY that check session. scope "local" matters: the default
  // ("global") would sign the user out on every device.
  await verifier.auth.signOut({ scope: "local" });

  // 2. Set the new password on the user's real session
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") {
      return { ok: false, error: "The new password must be different from the current one." };
    }
    if (error.code === "weak_password") {
      return { ok: false, error: "That password is too easy to guess. Try a longer one." };
    }
    console.error("changePassword failed:", error.code, error.message);
    return { ok: false, error: "The password wasn't changed. Try again." };
  }

  // Step 8.4: sign out every OTHER device on this account (this one
  // stays signed in) — if someone else knew the old password, they're out
  const { error: othersError } = await supabase.auth.signOut({ scope: "others" });
  if (othersError) console.error("sign out other devices failed:", othersError.message);

  await audit("password_changed", { actorId: me.id }); // Step 8.3
  return { ok: true, message: "Password changed. Any other devices signed in to your account were signed out." };
}
