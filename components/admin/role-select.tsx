// =====================================================================
//  components/admin/role-select.tsx
//  Role dropdown for one user on the Users page. Saves as soon as a new
//  role is picked, then shows a toast.
//
//  Optimistic update: the dropdown shows the new role immediately and
//  rolls back if the server says no.
//
//  Base UI note: passing  items={ROLE_LABELS}  to <Select> is what makes
//  the closed dropdown show "Admin" instead of the raw value "admin".
// =====================================================================
"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateUserRole } from "@/app/(app)/admin/users/actions";
import { isUserRole, ROLE_LABELS, ROLE_ORDER, type UserRole } from "@/lib/roles";

type Props = {
  userId: string;
  userName: string; // used for the screen-reader label
  role: UserRole;
};

export function RoleSelect({ userId, userName, role }: Props) {
  const [value, setValue] = useState<UserRole>(role);
  const [isPending, startTransition] = useTransition();

  function handleChange(next: unknown) {
    if (!isUserRole(next) || next === value) return;

    const previous = value;
    setValue(next); // show the new role straight away

    startTransition(async () => {
      const result = await updateUserRole(userId, next);
      if (result.ok) {
        toast.success(result.message);
      } else {
        setValue(previous); // put it back
        toast.error(result.error);
      }
    });
  }

  return (
    <Select
      items={ROLE_LABELS}
      value={value}
      onValueChange={handleChange}
      disabled={isPending}
    >
      <SelectTrigger aria-label={`Role for ${userName}`} className="w-36">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ROLE_ORDER.map((r) => (
          <SelectItem key={r} value={r}>
            {ROLE_LABELS[r]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
