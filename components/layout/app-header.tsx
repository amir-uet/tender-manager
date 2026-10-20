// =====================================================================
//  components/layout/app-header.tsx
//  Thin bar across the top of every signed-in page.
//    - Phones:  app name on the left (there is no sidebar to show it)
//    - Desktop: search box on the left                       (Step 6.4)
//    - Always:  search (phones: icon), notification bell + user menu
//               on the right
//
//  STEP 3.3 CHANGE: added the notification bell.
//  STEP 6.4 CHANGE: added the search box / search button.
//  STEP 9.1 CHANGE: the app name shows up to 1024 px (lg), because the
//  sidebar now starts there (tablets have no sidebar).
// =====================================================================

import Link from "next/link";
import { UserMenu } from "@/components/layout/user-menu";
import { NotificationBell } from "@/components/layout/notification-bell";
import { HeaderSearch } from "@/components/layout/header-search";
import type { Profile } from "@/lib/roles";

export function AppHeader({ profile, unreadCount }: { profile: Profile; unreadCount: number }) {
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-4 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:px-8">
      <Link href="/dashboard" className="text-[15px] font-semibold tracking-tight lg:hidden">
        Tender Manager
      </Link>

      <div className="flex flex-1 items-center justify-end gap-2 md:justify-between">
        <HeaderSearch />
        <div className="flex items-center gap-2">
          <NotificationBell initialUnread={unreadCount} />
          <UserMenu fullName={profile.full_name} email={profile.email} role={profile.role} />
        </div>
      </div>
    </header>
  );
}
