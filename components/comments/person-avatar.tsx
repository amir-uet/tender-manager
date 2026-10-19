// =====================================================================
//  components/comments/person-avatar.tsx
//  Round initials badge for a person ("SK" for Sara Khan). Same look
//  as the user menu in the header.
// =====================================================================

import { cn } from "cn";
import { getInitials } from "@/lib/roles";

type Props = {
  person: { full_name: string; email: string } | null; // null = deleted user
  size?: "sm" | "md";
};

export function PersonAvatar({ person, size = "md" }: Props) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-semibold",
        size === "sm" ? "size-6 text-[10px]" : "size-8 text-xs",
        person ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
      )}
    >
      {person ? getInitials(person.full_name, person.email) : "?"}
    </span>
  );
}
