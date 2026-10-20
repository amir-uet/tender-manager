// =====================================================================
//  app/(app)/profile/page.tsx            URL: /profile
//  Every signed-in user's own settings. Opened from the user menu
//  (avatar, top right) → Profile.
//
//  STEP 8.1 CHANGE: "Your data" — download a copy of your personal data.
//  STEP 8.5 CHANGE: a link to the privacy notice under that button.
// =====================================================================

import type { Metadata } from "next";
import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { ProfileForm } from "./profile-form";
import { PasswordForm } from "./password-form";
import { FileJson } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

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
      <PageHeader title="Profile" description="Your name, reminders, password and data." />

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

        {/* Step 8.1: GDPR right of access — a copy of everything held about
            you (app/api/users/[id]/export/route.ts) */}
        <section id="your-data" aria-labelledby="data-heading" className="scroll-mt-20 rounded-lg border bg-background p-5 sm:p-6">
          <h2 id="data-heading" className="text-base font-semibold">
            Your data
          </h2>
          <p className="mt-1 mb-4 max-w-prose text-sm text-muted-foreground">
            Download a copy of everything this app holds about you: your profile, the tenders and tasks
            you work on, your comments, uploads and activity. The file is in JSON, a standard format other
            programs can read.
          </p>
          <a href={`/api/users/${me.id}/export`} download className={buttonVariants({ variant: "outline" })}>
            <FileJson className="size-4" aria-hidden />
            Download my data
          </a>
          {/* Step 8.5: what is stored, why, where, for how long, your rights */}
          <p className="mt-4 text-sm text-muted-foreground">
            What we store, why, and your rights:{" "}
            <Link href="/privacy" className="font-medium text-primary underline-offset-4 hover:underline">
              Privacy notice
            </Link>
          </p>
        </section>
      </div>
    </>
  );
}
