// =====================================================================
//  app/(auth)/reset-password/page.tsx      URL: /reset-password
//  "Forgot password?" page. Public: "/reset-password" is already in
//  PUBLIC_PATHS in lib/supabase/middleware.ts.
//
//  Full flow:
//    /reset-password  →  email  →  /auth/confirm?type=recovery
//    →  "Continue"  →  /set-password  →  /dashboard
// =====================================================================

import type { Metadata } from "next";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Reset password" };

export default function ResetPasswordPage() {
  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>Reset your password</CardTitle>
        <CardDescription>
          Enter your work email and we&apos;ll send you a link to choose a new password.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ResetForm />
      </CardContent>
    </Card>
  );
}
