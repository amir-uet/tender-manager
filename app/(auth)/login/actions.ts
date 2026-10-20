// =====================================================================
//  app/(auth)/login/actions.ts
//  Server Actions for signing in and out. These run ONLY on the server,
//  so the password never touches any client-side JavaScript.
// =====================================================================
"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-next";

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
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    // Same message for wrong email / wrong password: don't reveal which
    return { error: "Incorrect email or password." };
  }

  // 3. Send them on to the page they wanted (with its ?query). Only
  //    pages on THIS site, never another website — see lib/safe-next.ts
  //    (open-redirect protection, tightened in Step 7.1).
  redirect(safeNextPath(parsed.data.next, "/dashboard"));
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
