// =====================================================================
//  components/admin/user-list.tsx
//  Shows the team on the Users page.
//    - Desktop (md and up): a table
//    - Phones: one card per person (tables are unreadable at 390px)
//  The admin's own row shows "(you)" and no controls, so they can never
//  demote or lock out themselves.
//
//  STEP 4 CHANGE: people who were invited but haven't accepted yet show
//  an "Invited" badge and a "Resend invite" button.
//
//  STEP 8.1 CHANGE: a "⋯" menu per person with the GDPR tools —
//  Download personal data, and Anonymise (deactivated people only).
//
//  Pure display component: the page fetches the data and passes it in.
// =====================================================================

import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RoleSelect } from "@/components/admin/role-select";
import { UserStatusButton } from "@/components/admin/user-status-button";
import { ResendInviteButton } from "@/components/admin/resend-invite-button";
import { UserMoreMenu } from "@/components/admin/user-more-menu";
import { getInitials, ROLE_LABELS, type Profile } from "@/lib/roles";

export type TeamMember = Profile & {
  created_at: string;
  pending: boolean; // invited, but hasn't accepted the invitation yet
};

type Props = {
  users: TeamMember[];
  currentUserId: string;
};

export function UserList({ users, currentUserId }: Props) {
  return (
    <>
      {/* ---------- Desktop table ---------- */}
      <div className="hidden overflow-hidden rounded-lg border bg-background md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Person</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Added</TableHead>
              <TableHead className="pr-4 text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => {
              const isMe = u.id === currentUserId;
              return (
                <TableRow key={u.id} className={u.is_active ? undefined : "text-muted-foreground"}>
                  <TableCell className="pl-4">
                    <PersonCell user={u} isMe={isMe} />
                  </TableCell>
                  <TableCell>
                    <RoleControl user={u} isMe={isMe} />
                  </TableCell>
                  <TableCell>
                    <StatusBadge user={u} />
                  </TableCell>
                  <TableCell className="text-sm tabular-nums text-muted-foreground">
                    {format(new Date(u.created_at), "d MMM yyyy")}
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    {!isMe && <RowActions user={u} />}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* ---------- Phone cards ---------- */}
      <ul className="space-y-3 md:hidden">
        {users.map((u) => {
          const isMe = u.id === currentUserId;
          return (
            <li key={u.id} className="rounded-lg border bg-background p-4">
              <div className="flex items-start justify-between gap-3">
                <PersonCell user={u} isMe={isMe} />
                <StatusBadge user={u} />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <RoleControl user={u} isMe={isMe} />
                {!isMe && <RowActions user={u} />}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

// ---------------------------------------------------------------------
// Small building blocks used by both layouts
// ---------------------------------------------------------------------

// Avatar + name + email
function PersonCell({ user, isMe }: { user: TeamMember; isMe: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground"
      >
        {getInitials(user.full_name, user.email)}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-foreground">
          {user.full_name || user.email}
          {isMe && <span className="ml-2 text-xs font-normal text-muted-foreground">(you)</span>}
        </p>
        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
      </div>
    </div>
  );
}

// Dropdown for others; plain text for yourself (can't change own role)
function RoleControl({ user, isMe }: { user: TeamMember; isMe: boolean }) {
  if (isMe) {
    return <span className="text-sm">{ROLE_LABELS[user.role]}</span>;
  }
  return (
    <RoleSelect
      // key: if the server sends a different role, start fresh from it
      key={`${user.id}-${user.role}`}
      userId={user.id}
      userName={user.full_name || user.email}
      role={user.role}
    />
  );
}

// Resend (only while pending) + Deactivate / Reactivate + ⋯ (GDPR tools)
function RowActions({ user }: { user: TeamMember }) {
  return (
    <div className="flex items-center justify-end gap-1">
      {user.pending && user.is_active && <ResendInviteButton userId={user.id} />}
      <UserStatusButton
        userId={user.id}
        userName={user.full_name || user.email}
        isActive={user.is_active}
      />
      <UserMoreMenu userId={user.id} userName={user.full_name || user.email} isActive={user.is_active} />
    </div>
  );
}

// Neutral colours on purpose: red/amber are reserved for deadlines
function StatusBadge({ user }: { user: TeamMember }) {
  if (!user.is_active) return <Badge variant="outline">Deactivated</Badge>;
  if (user.pending) return <Badge variant="outline">Invited</Badge>;
  return <Badge variant="secondary">Active</Badge>;
}
