// =====================================================================
//  components/ui/password-input.tsx
//  A password box with an eye button to show or hide what you typed.
//  Use it exactly like <Input>, just without type="password":
//
//    <PasswordInput id="password" name="password" autoComplete="current-password" required />
//
//  • The eye only changes what you SEE. The value, the form and the
//    browser's password manager work exactly as before.
//  • Clicking the eye keeps the cursor in the box (phones don't close
//    the keyboard).
//  • Keyboard and screen readers: the eye is a real button, labelled
//    "Show password" / "Hide password".
//  • The password is hidden again when its form is cleared (e.g. after
//    "Change password" succeeds).
//  • Edge adds its own eye to password boxes; that one is switched off
//    ([&::-ms-reveal]:hidden) so there are never two.
// =====================================================================
"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "cn";
import { Input } from "@/components/ui/input";

type Props = Omit<React.ComponentProps<typeof Input>, "type">;

export function PasswordInput({ className, ...props }: Props) {
  const [visible, setVisible] = React.useState(false);
  const wrapperRef = React.useRef<HTMLDivElement>(null);

  // Hide again when the surrounding form is reset
  React.useEffect(() => {
    const form = wrapperRef.current?.closest("form");
    if (!form) return;
    const hide = () => setVisible(false);
    form.addEventListener("reset", hide);
    return () => form.removeEventListener("reset", hide);
  }, []);

  return (
    <div ref={wrapperRef} className="relative">
      <Input
        {...props}
        type={visible ? "text" : "password"}
        // pr-10: room for the eye, so long passwords don't run under it
        className={cn("pr-10 [&::-ms-reveal]:hidden", className)}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        // Keep the focus (and the phone keyboard) in the password box
        onMouseDown={(e) => e.preventDefault()}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        aria-controls={props.id}
        title={visible ? "Hide password" : "Show password"}
        disabled={props.disabled}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
      >
        {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
      </button>
    </div>
  );
}
