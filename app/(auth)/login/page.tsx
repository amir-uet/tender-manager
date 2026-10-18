// =====================================================================
//  app/(auth)/login/page.tsx
//  The /login route. A Server Component: it reads ?next= from the URL
//  and renders the card + form.
// =====================================================================

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoginForm } from "./login-form";

type Props = {
  // In Next.js 15+ searchParams is a Promise and must be awaited
  searchParams: Promise<{ next?: string }>;
};

export default async function LoginPage({ searchParams }: Props) {
  const { next } = await searchParams;

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>Tender Manager</CardTitle>
        <CardDescription>Sign in with your work account</CardDescription>
      </CardHeader>
      <CardContent>
        <LoginForm next={next} />
      </CardContent>
    </Card>
  );
}
