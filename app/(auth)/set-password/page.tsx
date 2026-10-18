// =====================================================================
//  app/(auth)/set-password/page.tsx       URL: /set-password
//  "Choose your password" — the step after accepting an invitation
//  (and, from Step 5, after a password-reset link).
//
//  Not a public path: the proxy only lets signed-in people in. They are
//  signed in because the confirm page just exchanged their email token.
// =====================================================================

import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SetPasswordForm } from "./set-password-form";

export const metadata: Metadata = { title: "Choose your password" };

export default async function SetPasswordPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>Choose your password</CardTitle>
        <CardDescription>
          {user?.email ? (
            <>You&apos;ll use it with <span className="font-medium text-foreground">{user.email}</span> to sign in.</>
          ) : (
            "You'll use it to sign in from now on."
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SetPasswordForm />
      </CardContent>
    </Card>
  );
}
