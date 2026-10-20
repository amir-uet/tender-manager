// =====================================================================
//  app/(auth)/login/actions.ts
//  Server Actions for signing in and out. These run ONLY on the server,
//  so the password never touches any client-side JavaScript.
//
//  Step 8.3: sign-ins, failed sign-ins and sign-outs go to the audit log.
// =====================================================================
"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-next";
import { audit, profileIdByEmail } from "@/lib/audit";

// Shape of what the login form is allowed to send
const LoginSchema = z.object({
  email: z.email(),
  password: z.string().min(6),
  next: z.string().optional(), // page to return to after login
});

// State returned to the form (used by useActionState in login-form.tsx)
export type LoginState = { error?: string };

export async function login(
  _prev: LoginState,
  formData: FormData
): Promise<LoginState> {
  // 1. Validate input
  const parsed = LoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") || undefined,
  });
  if (!parsed.success) {
    return { error: "Enter a valid email and a password of at least 6 characters." };
  }

  // 2. Ask Supabase to sign the user in (sets the session cookie)
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    // Audit log (Step 8.3): which account was tried, if it exists —
    // never the typed email or password
    await audit("sign_in_failed", { subjectUserId: await profileIdByEmail(parsed.data.email) });
    // Same message for wrong email / wrong password: don't reveal which
    return { error: "Incorrect email or password." };
  }
  await audit("sign_in", { actorId: data.user.id });

  // 3. Send them on to the page they wanted (with its ?query). Only
  //    pages on THIS site, never another website — see lib/safe-next.ts
  //    (open-redirect protection, tightened in Step 7.1).
  redirect(safeNextPath(parsed.data.next, "/dashboard"));
}

export async function logout() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser(); // who, for the audit log
  await supabase.auth.signOut();
  if (data.user) await audit("sign_out", { actorId: data.user.id });
  redirect("/login");
}
