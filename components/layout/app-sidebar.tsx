// =====================================================================
//  components/layout/app-sidebar.tsx
//  Left-hand navigation, DESKTOP ONLY (hidden below the lg breakpoint,
//  1024 px, where the bottom bar in mobile-nav.tsx takes over).
//
//  STEP 9.1 CHANGE: starts at lg instead of md. On a 768 px tablet the
//  240 px sidebar left too little room for page titles and tables.
//
//  Client Component because it reads the current URL (usePathname) to
//  highlight the active page.
// =====================================================================
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { isActivePath, navForRole, type NavItem } from "@/lib/nav";
import type { UserRole } from "@/lib/roles";

export function AppSidebar({ role }: { role: UserRole }) {
  const pathname = usePathname();
  const items = navForRole(role);
  const mainItems = items.filter((i) => i.section === "main");
  const adminItems = items.filter((i) => i.section === "admin");

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex">
      {/* App name, same height as the top header so the lines meet */}
      <div className="flex h-14 shrink-0 items-center border-b border-sidebar-border px-5">
        <Link href="/dashboard" className="text-[15px] font-semibold tracking-tight">
          Tender Manager
        </Link>
      </div>

      <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        <NavList items={mainItems} pathname={pathname} />

        {/* Admin section only renders for roles that have admin links */}
        {adminItems.length > 0 && (
          <div>
            <p className="mb-1.5 px-3 text-xs font-medium text-sidebar-foreground/60">
              Administration
            </p>
            <NavList items={adminItems} pathname={pathname} />
          </div>
        )}
      </nav>
    </aside>
  );
}

// One group of links
function NavList({ items, pathname }: { items: NavItem[]; pathname: string }) {
  return (
    <ul className="space-y-0.5">
      {items.map((item) => {
        const active = isActivePath(pathname, item.href);
        const Icon = item.icon;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              // aria-current tells screen readers which page is open
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                "outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                active
                  ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
              )}
            >
              {/* Small bar on the left edge marks the active page */}
              {active && (
                <span
                  aria-hidden
                  className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-sidebar-primary"
                />
              )}
              <Icon className="size-4 shrink-0" aria-hidden />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
