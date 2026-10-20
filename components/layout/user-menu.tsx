// =====================================================================
//  components/layout/user-menu.tsx
//  Avatar button in the top-right corner. Opens a small menu showing
//  who is signed in, their role, a Profile link and Sign out.
//
//  Uses the shadcn DropdownMenu, which is built on Base UI's Menu.
//  Base UI rule: a DropdownMenuLabel must sit inside a DropdownMenuGroup,
//  otherwise it throws "MenuGroupContext is missing".
//
//  STEP 6 CHANGE: added "Profile" (navigates with the router, which is
//  the reliable way to go to a page from a Base UI menu item).
//  STEP 8.2 CHANGE: "Settings" for admins (Admin → Settings).
// =====================================================================
"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut, Settings, UserRound } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { logout } from "@/app/(auth)/login/actions";
import { getInitials, ROLE_LABELS, type UserRole } from "@/lib/roles";

type Props = {
  fullName: string;
  email: string;
  role: UserRole;
};

export function UserMenu({ fullName, email, role }: Props) {
  const router = useRouter();
  // isPending is true while the sign-out request is running
  const [isPending, startTransition] = useTransition();
  const displayName = fullName || email;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="flex items-center gap-2 rounded-full p-1 pr-2 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted"
      >
        {/* Round avatar with initials */}
        <span className="flex size-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
          {getInitials(fullName, email)}
        </span>
        {/* Name only on wider screens, to save space on phones */}
        <span className="hidden max-w-40 truncate font-medium sm:inline">{displayName}</span>
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="space-y-0.5">
            <span className="block truncate text-sm font-medium text-foreground">{displayName}</span>
            <span className="block truncate text-xs font-normal text-muted-foreground">{email}</span>
            <span className="mt-1.5 inline-block rounded-sm bg-muted px-1.5 py-0.5 text-xs font-medium text-foreground">
              {ROLE_LABELS[role]}
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuItem onClick={() => router.push("/profile")}>
          <UserRound className="size-4" aria-hidden />
          Profile
        </DropdownMenuItem>
        {/* Step 8.2: admins reach Settings here too (it isn't in the phone bar) */}
        {role === "admin" && (
          <DropdownMenuItem onClick={() => router.push("/admin/settings")}>
            <Settings className="size-4" aria-hidden />
            Settings
          </DropdownMenuItem>
        )}

        <DropdownMenuItem
          disabled={isPending}
          // Calling a Server Action from a click handler: it signs out on
          // the server, clears the cookie and redirects to /login
          onClick={() => startTransition(() => logout())}
        >
          <LogOut className="size-4" aria-hidden />
          {isPending ? "Signing out..." : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
