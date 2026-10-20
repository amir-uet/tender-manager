// =====================================================================
//  components/admin/user-more-menu.tsx                        Step 8.1
//  The "⋯" menu on each row of the Users page (GDPR tools):
//
//    Download personal data   JSON file of everything held about them
//                             (app/api/users/[id]/export/route.ts)
//    Anonymise…               only for DEACTIVATED people — opens a
//                             confirmation where the admin types the
//                             person's name (anonymise-user-dialog.tsx)
// =====================================================================

"use client";

import { useState } from "react";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { FileJson, MoreHorizontal, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AnonymiseUserDialog } from "@/components/admin/anonymise-user-dialog";

type Props = {
  userId: string;
  userName: string;
  isActive: boolean;
};

// Same look as the app's other menu items (components/ui/dropdown-menu)
const LINK_ITEM_CLASS =
  "cn-dropdown-menu-item relative flex cursor-default items-center outline-hidden select-none [&_svg]:pointer-events-none [&_svg]:shrink-0";

export function UserMoreMenu({ userId, userName, isActive }: Props) {
  const [anonymiseOpen, setAnonymiseOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`More actions for ${userName}`} />}>
          <MoreHorizontal className="size-4" aria-hidden />
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-60">
          {/* A real link: the browser saves the file the server sends */}
          <MenuPrimitive.LinkItem
            data-slot="dropdown-menu-item"
            href={`/api/users/${userId}/export`}
            download
            closeOnClick
            className={LINK_ITEM_CLASS}
          >
            <FileJson className="size-4" aria-hidden />
            Download personal data
          </MenuPrimitive.LinkItem>

          {/* Erasure only after deactivation: two separate decisions */}
          <DropdownMenuSeparator />
          {isActive ? (
            <DropdownMenuItem disabled>
              <UserX className="size-4" aria-hidden />
              <span className="flex flex-col">
                <span>Anonymise…</span>
                <span className="text-xs">Deactivate them first</span>
              </span>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem variant="destructive" onClick={() => setAnonymiseOpen(true)}>
              <UserX className="size-4" aria-hidden />
              Anonymise…
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Outside the menu so it stays open after the menu closes */}
      <AnonymiseUserDialog
        userId={userId}
        userName={userName}
        open={anonymiseOpen}
        onOpenChange={setAnonymiseOpen}
      />
    </>
  );
}
