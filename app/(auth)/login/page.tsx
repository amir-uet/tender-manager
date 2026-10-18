// =====================================================================
//  app/(auth)/login/page.tsx
//  The /login route. A Server Component: it reads ?next= and ?error=
//  from the URL and renders the card + form.
//
//  ?error=inactive is set by /auth/signout when a deactivated user is
//  signed out, so they understand why they are back here.
// =====================================================================

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoginForm } from "./login-form";

// Known error codes → message shown above the form
const ERROR_MESSAGES: Record<string, string> = {
  inactive: "Your account is not active. Ask an administrator to restore access.",
};

type Props = {
  // In Next.js 15+ searchParams is a Promise and must be awaited
  searchParams: Promise<{ next?: string; error?: string }>;
};

export default async function LoginPage({ searchParams }: Props) {
  const { next, error } = await searchParams;
  const errorMessage = error ? ERROR_MESSAGES[error] : undefined;

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>Tender Manager</CardTitle>
        <CardDescription>Sign in with your work account</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {errorMessage && (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
          >
            {errorMessage}
          </p>
        )}
        <LoginForm next={next} />
      </CardContent>
    </Card>
  );
}
