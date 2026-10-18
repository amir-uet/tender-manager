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
//  STEP 3 CHANGE: added <Toaster />, the pop-up messages such as
//  "Sara is now Manager." Any client component can now call
//  toast.success("...") or toast.error("...") from "sonner".
// =====================================================================

import { requireProfile } from "@/lib/auth";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppHeader } from "@/components/layout/app-header";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Toaster } from "@/components/ui/sonner";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireProfile();

  return (
    <div className="min-h-dvh bg-muted/40">
      {/* Only the role string goes to the client components, nothing more */}
      <AppSidebar role={profile.role} />

      {/* md:pl-60 leaves room for the 240px fixed sidebar on desktop */}
      <div className="flex min-h-dvh flex-col md:pl-60">
        <AppHeader profile={profile} />

        {/* pb-24 on phones so content is not hidden behind the bottom bar */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 md:px-8 md:pb-10">
          {children}
        </main>
      </div>

      <MobileNav role={profile.role} />

      {/* Top-centre so toasts never sit under the phone bottom bar */}
      <Toaster position="top-center" />
    </div>
  );
}
