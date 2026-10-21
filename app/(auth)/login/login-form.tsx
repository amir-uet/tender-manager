// =====================================================================
//  app/(auth)/login/login-form.tsx
//  The interactive part of the login page. It is a Client Component so
//  it can show a "Signing in..." state and the error message returned
//  by the server action.
//
//  Eye button to show / hide the password: components/ui/password-input.tsx
// =====================================================================
"use client";

import { useActionState } from "react";
import { login, type LoginState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";

type Props = {
  next?: string; // where to go after login (comes from the URL ?next=...)
};

export function LoginForm({ next }: Props) {
  // useActionState wires the form to the server action:
  //   state   → last result returned by login() (our error message)
  //   action  → what the <form> calls on submit
  //   pending → true while the request is in flight
  const [state, action, pending] = useActionState<LoginState, FormData>(
    login,
    {}
  );

  return (
    <form action={action} className="space-y-4">
      {/* Hidden field carries the return path through the submit */}
      {next && <input type="hidden" name="next" value={next} />}

      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password"
          required
        />
      </div>

      {/* Error from the server action, if any */}
      {state.error && (
        <p className="text-sm text-destructive" role="alert">
          {state.error}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Signing in..." : "Sign in"}
      </Button>
    </form>
  );
}
