// =====================================================================
//  app/(app)/profile/page.tsx            URL: /profile
//  Every signed-in user's own settings. Opened from the user menu
//  (avatar, top right) → Profile.
// =====================================================================

import type { Metadata } from "next";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { ProfileForm } from "./profile-form";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const me = await requireProfile();

  // notify_email isn't part of the shared Profile type, so fetch it here
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("notify_email")
    .eq("id", me.id)
    .maybeSingle();

  return (
    <>
      <PageHeader title="Profile" description="Your name, reminders and password." />

      <div className="max-w-2xl space-y-6">
        <section aria-labelledby="details-heading" className="rounded-lg border bg-background p-5 sm:p-6">
          <h2 id="details-heading" className="mb-4 text-base font-semibold">
            Your details
          </h2>
          <ProfileForm
            fullName={me.full_name}
            email={me.email}
            role={me.role}
            notifyEmail={data?.notify_email ?? true}
          />
        </section>

        <section aria-labelledby="password-heading" className="rounded-lg border bg-background p-5 sm:p-6">
          <h2 id="password-heading" className="mb-4 text-base font-semibold">
            Change password
          </h2>
          <PasswordForm />
        </section>
      </div>
    </>
  );
}
