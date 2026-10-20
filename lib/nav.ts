// =====================================================================
//  lib/nav.ts
//  The app's navigation menu, defined ONCE and used by both the desktop
//  sidebar and the mobile bottom bar.
//
//  To add a page to the menu later, add one object to NAV_ITEMS.
//  `roles` limits who sees the link (leave it out = everyone).
//  Hiding a link is only cosmetic — the page itself must still call
//  requireRole() and the database still enforces RLS.
// =====================================================================

import {
  FileText,
  History,
  LayoutDashboard,
  ListChecks,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { UserRole } from "@/lib/roles";

export type NavItem = {
  label: string;       // text in the sidebar
  shortLabel?: string; // shorter text for the mobile bar (optional)
  href: string;
  icon: LucideIcon;
  section: "main" | "admin";
  roles?: UserRole[];  // who can see it; undefined = all roles
  phone?: boolean;     // false = not in the phone bottom bar (Step 8.2)
};

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, section: "main" },
  { label: "Tenders",   href: "/tenders",   icon: FileText,        section: "main" },
  { label: "My tasks",  shortLabel: "Tasks", href: "/tasks", icon: ListChecks, section: "main" },
  // Step 5.3: every change across all tenders
  { label: "Activity",  href: "/activity",  icon: History, section: "admin", roles: ["admin", "manager"] },
  { label: "Users",     href: "/admin/users", icon: Users, section: "admin", roles: ["admin"] },
  // Step 8.2: data retention. Not in the phone bar (it would be a 6th
  // icon there); on phones it's in the avatar menu instead.
  { label: "Settings",  href: "/admin/settings", icon: Settings, section: "admin", roles: ["admin"], phone: false },
  // Step 8.3: who did what (sign-ins, user changes, exports, retention).
  // On phones: Settings page → "Audit log".
  { label: "Audit log", href: "/admin/audit", icon: ShieldCheck, section: "admin", roles: ["admin"], phone: false },
];

// Only the links this role is allowed to see
export function navForRole(role: UserRole): NavItem[] {
  return NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(role));
}

// The links for the phone bottom bar (some admin pages are left out)
export function phoneNavForRole(role: UserRole): NavItem[] {
  return navForRole(role).filter((item) => item.phone !== false);
}

// Is this link the current page?  /tenders/123 still highlights "Tenders"
export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + "/");
}
