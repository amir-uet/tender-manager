// =====================================================================
//  app/privacy/page.tsx                  URL: /privacy        Step 8.5
//  The privacy notice: what the app stores about the people who use it,
//  why, where, for how long, and their rights (GDPR Articles 13–14).
//
//  • PUBLIC: readable before signing in (linked under the sign-in card,
//    and from Profile → Your data). "/privacy" is in PUBLIC_PATHS in
//    lib/supabase/middleware.ts.
//  • Company name, address and contact email come from lib/privacy.ts —
//    fill them in there before going live.
//  • Signed-in team members see the CURRENT retention setting (years);
//    visitors who aren't signed in see the general rule instead (the
//    database only shares settings with active team members).
//
//  If you change the wording, also change `lastUpdated` in lib/privacy.ts.
// =====================================================================

import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { NOTIFICATIONS_KEEP_MONTHS, PRIVACY } from "@/lib/privacy";
import { AUDIT_KEEP_YEARS } from "@/lib/audit";
import { DEFAULT_RETENTION_YEARS } from "@/lib/retention";

export const metadata: Metadata = { title: "Privacy notice" };

// ---------------------------------------------------------------------
// Small building blocks, so every section looks the same
// ---------------------------------------------------------------------

// A numbered section with its heading
function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  const id = `section-${n}`;
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-base font-semibold">
        <span className="mr-2 text-muted-foreground tabular-nums">{n}.</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

// A paragraph in the body text style
function P({ children }: { children: ReactNode }) {
  return <p className="max-w-prose text-sm leading-6 text-muted-foreground">{children}</p>;
}

// A bordered list of "term → explanation" rows.
// Phone: term above its text. Wider screens: two columns.
function InfoList({ items }: { items: { term: string; body: ReactNode }[] }) {
  return (
    <dl className="divide-y rounded-lg border">
      {items.map((item) => (
        <div key={item.term} className="grid gap-1 px-4 py-3 sm:grid-cols-[11rem_1fr] sm:gap-4">
          <dt className="text-sm font-medium">{item.term}</dt>
          <dd className="text-sm leading-6 text-muted-foreground">{item.body}</dd>
        </div>
      ))}
    </dl>
  );
}

// "What" in normal text, "Why" underneath in the muted colour
function WhatWhy({ what, why }: { what: ReactNode; why: ReactNode }) {
  return (
    <>
      <span className="text-foreground">{what}</span>
      <span className="mt-1 block">
        <span className="font-medium">Why: </span>
        {why}
      </span>
    </>
  );
}

// A link inside body text
function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="font-medium text-primary underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}

// "2026-10-21" → "21 October 2026"
function longDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`)
  );
}

// ---------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------
export default async function PrivacyPage() {
  const supabase = await createClient();

  // Who is reading (for the "Back" link), and the current retention
  // setting. retention_years() answers only for active team members;
  // for anyone else it fails and we show the general rule instead.
  const [{ data: auth }, { data: years, error: yearsError }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.rpc("retention_years"),
  ]);
  const signedIn = !!auth.user;
  const retentionYears = !yearsError && typeof years === "number" ? years : null;

  const retentionText =
    retentionYears === null
      ? `Closed tenders are archived automatically after the number of years set by the administrators (${DEFAULT_RETENTION_YEARS} years unless they change it; sign in to see the current setting).`
      : retentionYears === 0
        ? "Closed tenders are currently not archived automatically (the administrators have switched this off)."
        : `Closed tenders are archived automatically after ${retentionYears} ${retentionYears === 1 ? "year" : "years"} (the current setting).`;

  const contact = (
    <a href={`mailto:${PRIVACY.contactEmail}`} className="font-medium text-primary underline-offset-4 hover:underline">
      {PRIVACY.contactEmail}
    </a>
  );

  return (
    <div className="min-h-screen bg-muted/40">
      {/* Top bar: app name + the way back (not printed) */}
      <header className="border-b bg-background print:hidden">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
          <span className="font-semibold">Tender Manager</span>
          <Link
            href={signedIn ? "/profile" : "/login"}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {signedIn ? "Back to your profile" : "Back to sign in"}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 sm:py-10 print:p-0">
        <article className="space-y-8 rounded-lg border bg-background p-5 sm:p-8 print:border-0 print:p-0">
          {/* ---- Title ---------------------------------------------- */}
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">Privacy notice</h1>
            <p className="text-sm text-muted-foreground">
              How Tender Manager uses your personal data · Last updated{" "}
              <time dateTime={PRIVACY.lastUpdated}>{longDate(PRIVACY.lastUpdated)}</time>
            </p>
            <P>
              Tender Manager is {PRIVACY.company}&apos;s internal app for preparing tenders (bids). This notice
              explains what the app stores about the people who use it, why, where, for how long, and what you
              can do about it.
            </P>
          </div>

          {/* ---- The short version ----------------------------------- */}
          <div className="rounded-lg bg-muted/60 p-4 sm:p-5">
            <h2 className="text-sm font-semibold">In short</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-muted-foreground">
              <li>Only what the work needs: your name, work email and role, and the work you do in the app.</li>
              <li>The app&apos;s data is stored in the EU, in Frankfurt, Germany.</li>
              <li>No advertising, no tracking, no analytics. Only the cookies needed to keep you signed in.</li>
              <li>You can download your data at any time, and ask for your name to be removed when you leave.</li>
            </ul>
          </div>

          {/* ---- 1 ----------------------------------------------------- */}
          <Section n={1} title="Who is responsible">
            <P>
              {PRIVACY.company}, {PRIVACY.address}, decides how this app uses personal data (the
              &ldquo;controller&rdquo;). For questions or requests about your data, write to {contact} or ask any
              administrator of the app.
              {PRIVACY.dpoContact ? <> Data protection officer: {PRIVACY.dpoContact}.</> : null}
            </P>
          </Section>

          {/* ---- 2 ----------------------------------------------------- */}
          <Section n={2} title="What we store and why">
            <InfoList
              items={[
                {
                  term: "Your account",
                  body: (
                    <WhatWhy
                      what="Name, work email, role, whether your account is active, and whether you want email notifications. Your password is stored only in scrambled (hashed) form: nobody can read it, administrators included."
                      why="to let you sign in and give you the right permissions."
                    />
                  ),
                },
                {
                  term: "Your work",
                  body: (
                    <WhatWhy
                      what="Tenders, tasks, documents and comments you add or are given, and @mentions of your name."
                      why="this is what the app is for: preparing the company's bids together."
                    />
                  ),
                },
                {
                  term: "Notifications and emails",
                  body: (
                    <WhatWhy
                      what="Reminders about deadlines and tasks, @mentions, invitations and password-reset emails."
                      why="to keep you informed. You can turn reminder and mention emails off in your Profile; invitations and password resets always go by email."
                    />
                  ),
                },
                {
                  term: "Activity history",
                  body: (
                    <WhatWhy
                      what="Who created or changed what on each tender, and when."
                      why="so the team can follow how a tender developed."
                    />
                  ),
                },
                {
                  term: "Audit log",
                  body: (
                    <WhatWhy
                      what="Sign-ins, failed sign-ins, sign-outs, password changes, account changes and data downloads, with the person and the time. No IP addresses."
                      why="to protect the app and the company's data. Only administrators can see it."
                    />
                  ),
                },
                {
                  term: "Saved filters",
                  body: <WhatWhy what="Tender list views you save." why="so you can reopen them quickly." />,
                },
                {
                  term: "Technical logs",
                  body: (
                    <WhatWhy
                      what="Our service providers record technical details such as your IP address, browser and the time of each request."
                      why="to run the service and protect it from attacks."
                    />
                  ),
                },
              ]}
            />
            <P>
              We use this data to carry out the company&apos;s tender work under your employment or service
              contract (Article 6(1)(b) GDPR), and because the company has a legitimate interest in organised,
              secure work and in keeping its business records (Article 6(1)(f) GDPR). Where the law requires
              records to be kept, for example for tax or accounting, Article 6(1)(c) GDPR applies.
            </P>
            <P>
              We don&apos;t use your data for advertising, don&apos;t sell or share it for anyone else&apos;s
              purposes, and don&apos;t make automated decisions about you.
            </P>
          </Section>

          {/* ---- 3 ----------------------------------------------------- */}
          <Section n={3} title="Who can see it">
            <P>
              <span className="font-medium text-foreground">Inside the company:</span> all active team members can
              see tenders, tasks, documents and comments, and the names of the people working on them.
              Administrators manage accounts and can see the audit log. Only you can see your notifications and
              saved filters.
            </P>
            <P>
              <span className="font-medium text-foreground">Service providers</span> process data only on the
              company&apos;s instructions:
            </P>
            <InfoList
              items={[
                { term: "Supabase", body: "Database, sign-in and file storage. Stored in Frankfurt, Germany (EU)." },
                {
                  term: "Vercel",
                  body: "Runs the app, in Frankfurt, Germany (EU). Pages are delivered through Vercel's worldwide network.",
                },
                { term: "Google (Gmail)", body: "Sends the app's emails." },
              ]}
            />
            <P>
              Supabase, Vercel and Google are US companies. Where your data can be reached from outside the EU,
              for example for technical support, it is protected by the EU Standard Contractual Clauses or the
              EU–U.S. Data Privacy Framework.
            </P>
          </Section>

          {/* ---- 4 ----------------------------------------------------- */}
          <Section n={4} title="How long we keep it">
            <InfoList
              items={[
                {
                  term: "Your account",
                  body: "While you are on the team. When you leave, an administrator deactivates it. On request it is anonymised: your name and email are replaced with “Former user” everywhere.",
                },
                {
                  term: "Tenders and their tasks, documents, comments and history",
                  body: (
                    <>
                      Business records, kept as long as the company needs them for its work and legal duties.{" "}
                      {retentionText} Archived tenders leave everyday lists and are kept until an administrator
                      deletes them.
                    </>
                  ),
                },
                {
                  term: "Notifications",
                  body: `${NOTIFICATIONS_KEEP_MONTHS} months, then deleted automatically.`,
                },
                { term: "Audit log", body: `${AUDIT_KEEP_YEARS} years, then deleted automatically.` },
                { term: "Emails", body: "In your mailbox, for as long as you keep them." },
                {
                  term: "Providers' technical logs",
                  body: "A short time (days to weeks), set by each provider.",
                },
              ]}
            />
          </Section>

          {/* ---- 5 ----------------------------------------------------- */}
          <Section n={5} title="Your rights">
            <InfoList
              items={[
                {
                  term: "See your data",
                  body: (
                    <>
                      Profile → <TextLink href="/profile#your-data">Download my data</TextLink>, at any time.
                    </>
                  ),
                },
                {
                  term: "Take it with you",
                  body: "That download is a standard JSON file other programs can read.",
                },
                {
                  term: "Correct it",
                  body: (
                    <>
                      Change your name in your <TextLink href="/profile">Profile</TextLink>. Ask an administrator
                      for anything else.
                    </>
                  ),
                },
                {
                  term: "Erase it",
                  body: "Ask an administrator to anonymise your account. Business records such as tenders and comments stay, but no longer show your name.",
                },
                {
                  term: "Object or restrict",
                  body: "Tell us if you disagree with how your data is used, and we will look at it.",
                },
                {
                  term: "Complain",
                  body: "To the data protection authority in the country where you live or work.",
                },
              ]}
            />
            <P>To use any of these rights, write to {contact}. We reply within one month.</P>
          </Section>

          {/* ---- 6 ----------------------------------------------------- */}
          <Section n={6} title="Cookies">
            <P>
              The app uses only the cookies it needs to keep you signed in. They are strictly necessary, so the
              app doesn&apos;t ask for consent. There are no advertising or analytics cookies.
            </P>
          </Section>

          {/* ---- 7 ----------------------------------------------------- */}
          <Section n={7} title="How your data is protected">
            <P>
              Encrypted connections (HTTPS) everywhere, data encrypted at rest, access rules enforced by the
              database itself, passwords stored only in hashed form, other devices signed out when you change
              your password, and account changes recorded in the audit log.
            </P>
          </Section>

          {/* ---- 8 ----------------------------------------------------- */}
          <Section n={8} title="Changes to this notice">
            <P>When this notice changes, the date at the top changes too.</P>
          </Section>
        </article>
      </main>
    </div>
  );
}
