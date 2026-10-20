// =====================================================================
//  components/layout/mobile-nav.tsx
//  Bottom navigation bar for PHONES AND TABLETS (hidden from the lg
//  breakpoint, 1024 px, up, where the sidebar takes over). Same links as
//  the sidebar, from lib/nav.ts, so the two can never drift apart.
//
//  STEP 9.1 CHANGE: shown up to lg instead of md (tablets included).
// =====================================================================
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { isActivePath, phoneNavForRole } from "@/lib/nav";
import type { UserRole } from "@/lib/roles";

export function MobileNav({ role }: { role: UserRole }) {
  const pathname = usePathname();
  // Step 8.2: pages marked phone: false (Settings) aren't in the bar
  const items = phoneNavForRole(role);

  return (
    <nav
      aria-label="Main"
      // The safe-area bottom padding keeps the bar above the iPhone home indicator
      className="fixed inset-x-0 bottom-0 z-30 border-t bg-background pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul
        className="grid"
        // One equal column per visible link (3 for most people, 5 for admins)
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  // 56px tall: comfortable thumb target
                  "flex h-14 flex-col items-center justify-center gap-1 text-[11px] outline-none focus-visible:bg-muted",
                  active ? "font-medium text-foreground" : "text-muted-foreground"
                )}
              >
                <Icon
                  className={cn("size-5", active && "text-primary")}
                  strokeWidth={active ? 2.25 : 1.75}
                  aria-hidden
                />
                {item.shortLabel ?? item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
