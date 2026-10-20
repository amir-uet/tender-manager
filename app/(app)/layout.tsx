// =====================================================================
//  app/(app)/layout.tsx
//  The frame around EVERY signed-in page: sidebar (desktop), top header,
//  bottom bar (phones). Any page placed inside app/(app)/ gets it.
//
//  "(app)" is a route group: the folder name is NOT part of the URL,
//  so app/(app)/dashboard/page.tsx is still /dashboard.
//
//  requireProfile() runs on every page load: a user who was deactivated
//  is signed out on their very next click.
//
//  STEP 3 CHANGE: <Toaster /> for pop-up messages.
//  STEP 3.3 CHANGE: loads the unread-notification count for the bell.
//  STEP 7.6 CHANGE: printing. The sidebar, header, phone bar and pop-ups
//    are hidden on paper ("print:hidden"), the page uses the full paper
//    width, and app/print.css sets A4 landscape + keeps chart colours.
//    The wrappers use "contents" so on screen they change nothing (the
//    sticky header still sticks).
// =====================================================================

import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppHeader } from "@/components/layout/app-header";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Toaster } from "@/components/ui/sonner";
import "../print.css";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireProfile();

  // Number on the bell when the page first loads (the bell keeps it
  // fresh itself after that). head: true → count only, no rows.
  const supabase = await createClient();
  const { count: unreadCount } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", profile.id)
    .is("read_at", null);

  return (
    <div className="min-h-dvh bg-muted/40 print:bg-white">
      {/* Only the role string goes to the client components, nothing more */}
      <div className="contents print:hidden">
        <AppSidebar role={profile.role} />
      </div>

      {/* lg:pl-60 leaves room for the 240px fixed sidebar on desktop
          (not needed on paper: the sidebar isn't printed).
          Step 9.1: the sidebar starts at 1024 px (lg) instead of 768 px
          (md); tablets get the full width + the bottom bar instead. */}
      <div className="flex min-h-dvh flex-col lg:pl-60 print:min-h-0 print:pl-0">
        <div className="contents print:hidden">
          <AppHeader profile={profile} unreadCount={unreadCount ?? 0} />
        </div>

        {/* pb-24 on phones and tablets so content is not hidden behind
            the bottom bar (Step 9.1: up to lg, like the bar itself) */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 md:px-8 lg:pb-10 print:max-w-none print:p-0">
          {children}
        </main>
      </div>

      <div className="contents print:hidden">
        <MobileNav role={profile.role} />

        {/* Top-centre so toasts never sit under the phone bottom bar */}
        <Toaster position="top-center" />
      </div>
    </div>
  );
}
