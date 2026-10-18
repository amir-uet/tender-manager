// =====================================================================
//  app/(auth)/auth/confirm/page.tsx      URL: /auth/confirm?token_hash=…
//
//  Where the links in invitation (and later, password-reset) emails
//  land. The email template in Supabase builds the link like this:
//    {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/set-password
//
//  WHY A BUTTON instead of signing in straight away?
//  Company mail scanners (e.g. Microsoft Defender Safe Links) open every
//  link in an email to check it. If opening the link used up the
//  one-time token, the real person would get "link expired". Here,
//  opening the page does nothing — only pressing the button does.
//
//  /auth/* is a public path in lib/supabase/middleware.ts, so people
//  who aren't signed in yet can reach this page.
// =====================================================================

import type { Metadata } from "next";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmForm } from "./confirm-form";

export const metadata: Metadata = { title: "Confirm" };

// Wording for each kind of link
const COPY = {
  invite: {
    title: "Join Tender Manager",
    description: "You've been invited to your team's tender workspace. Accept to choose your password.",
    button: "Accept invitation",
  },
  recovery: {
    title: "Reset your password",
    description: "Continue to choose a new password for your account.",
    button: "Continue",
  },
} as const;

type Props = {
  searchParams: Promise<{ token_hash?: string; type?: string; next?: string }>;
};

export default async function ConfirmPage({ searchParams }: Props) {
  const { token_hash, type, next } = await searchParams;
  const isKnownType = type === "invite" || type === "recovery";

  // Broken or hand-typed link
  if (!token_hash || !isKnownType) {
    return (
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>This link isn&apos;t complete</CardTitle>
          <CardDescription>
            Open the link again from your email. If it still doesn&apos;t work, ask your admin to send a new one.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const copy = COPY[type];

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{copy.title}</CardTitle>
        <CardDescription>{copy.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <ConfirmForm tokenHash={token_hash} type={type} next={next} buttonLabel={copy.button} />
      </CardContent>
    </Card>
  );
}
