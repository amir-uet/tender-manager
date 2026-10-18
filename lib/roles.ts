// =====================================================================
//  lib/roles.ts
//  Role names and labels shared by server AND client code.
//
//  Kept separate from lib/auth.ts on purpose: lib/auth.ts talks to
//  Supabase on the server, so client components must never import it.
//  This file has no server code, so anything can import it.
//
//  The four values must match the  user_role  enum in the database.
// =====================================================================

export type UserRole = "admin" | "manager" | "member" | "viewer";

// What a user row from the  profiles  table looks like in the app
export type Profile = {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  avatar_url: string | null;
};

// Display order in dropdowns: most powerful first
export const ROLE_ORDER: UserRole[] = ["admin", "manager", "member", "viewer"];

// Human-friendly names shown in the UI
export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  manager: "Manager",
  member: "Member",
  viewer: "Viewer",
};

// One line per role, shown on the Users page so admins choose correctly.
// Keep in sync with the RLS policies in 0001_initial_schema.sql.
export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin: "Everything, plus managing users and app settings.",
  manager: "Creates and edits any tender, assigns owners, changes status.",
  member: "Works on tenders they own or are added to.",
  viewer: "Reads everything and exports, but cannot change anything.",
};

// Type guard: is this string one of our four roles?
export function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && (ROLE_ORDER as string[]).includes(value);
}

// "Ada Lovelace" → "AL",  "amir.uet@gmail.com" → "AM"
// Used for the round avatars.
export function getInitials(fullName: string, email: string): string {
  const source = fullName.trim() || email;
  const parts = source.split(/[\s._@-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}
