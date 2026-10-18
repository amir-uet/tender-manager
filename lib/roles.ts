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

// Human-friendly names shown in the UI
export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  manager: "Manager",
  member: "Member",
  viewer: "Viewer",
};

// "Ada Lovelace" → "AL",  "amir.uet@gmail.com" → "AM"
// Used for the round avatar in the user menu.
export function getInitials(fullName: string, email: string): string {
  const source = fullName.trim() || email;
  const parts = source.split(/[\s._@-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}
