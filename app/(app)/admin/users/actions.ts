// =====================================================================
//  app/(app)/admin/users/actions.ts
//  Server Actions behind the Users page:
//    - updateUserRole   change a role               (Step 3)
//    - setUserActive    deactivate / reactivate     (Step 3)
//    - inviteUser       send an invitation email    (Step 4, new)
//    - resendInvite     send the invitation again   (Step 4, new)
//    - anonymiseUser    GDPR erasure ("Former user") (Step 8.1, new)
//
//  Protection, outermost first:
//    1. requireRole(["admin"])  → non-admins are turned away
//    2. Self-check              → an admin can't demote or lock out
//                                 themselves
//    3. Database RLS            → Postgres refuses non-admin changes
//  The secret-key admin client is used ONLY for Supabase Auth (invite
//  email, blocking/unblocking a login, anonymising a login), always
//  after step 1 has confirmed the caller is an admin.
//
//  Each action returns { ok, message } or { ok: false, error } so the
//  page can show a toast instead of crashing.
//
//  Audit log (Step 8.3): invitations are logged here; role changes,
//  (de)activation and anonymisation are logged by the DATABASE itself
//  (trigger in supabase/migrations/0005_audit_log.sql).
// =====================================================================
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminKey } from "@/lib/supabase/admin";
import { ROLE_LABELS, ROLE_ORDER, type UserRole } from "@/lib/roles";
import { audit } from "@/lib/audit";

export type ActionResult =
  | { ok: true; message: string }
  | { ok: false; error: string };

// ---------------------------------------------------------------------
// Input rules (never trust what the browser sends)
// ---------------------------------------------------------------------
const RoleEnum = z.enum(ROLE_ORDER as [UserRole, ...UserRole[]]);

const RoleChangeSchema = z.object({
  userId: z.uuid(),
  role: RoleEnum,
});

const StatusChangeSchema = z.object({
  userId: z.uuid(),
  active: z.boolean(),
});

const InviteSchema = z.object({
  email: z.email("Enter a valid email address.").trim().toLowerCase(),
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the person's full name.")
    .max(100, "Keep the name under 100 characters."),
  role: RoleEnum,
});

// ---------------------------------------------------------------------
// Turn Supabase invite errors into plain-English messages
// ---------------------------------------------------------------------
function inviteErrorMessage(error: { code?: string; message: string }, email: string) {
  switch (error.code) {
    case "email_exists":
      return `${email} already has an account. Find them in the list below.`;
    case "over_email_send_rate_limit":
      return "Too many emails were sent recently. Wait a few minutes and try again.";
    default:
      // Most other failures here are SMTP problems (wrong Gmail app password etc.)
      console.error("invite failed:", error.code, error.message);
      return "The invitation email couldn't be sent. Check the SMTP settings in Supabase, then try again.";
  }
}

// ---------------------------------------------------------------------
// Change someone's role
// ---------------------------------------------------------------------
export async function updateUserRole(
  userId: string,
  role: string
): Promise<ActionResult> {
  const me = await requireRole(["admin"]);

  const parsed = RoleChangeSchema.safeParse({ userId, role });
  if (!parsed.success) {
    return { ok: false, error: "That role change isn't valid." };
  }
  if (parsed.data.userId === me.id) {
    return { ok: false, error: "You can't change your own role. Ask another admin." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ role: parsed.data.role })
    .eq("id", parsed.data.userId)
    .select("full_name, email")
    .maybeSingle(); // returns the updated row, or null if none matched

  if (error) {
    console.error("updateUserRole failed:", error.message);
    return { ok: false, error: "The role wasn't saved. Try again." };
  }
  if (!data) {
    return { ok: false, error: "That user no longer exists." };
  }

  // Re-render the Users page with fresh data
  revalidatePath("/admin/users");

  const name = data.full_name || data.email;
  return { ok: true, message: `${name} is now ${ROLE_LABELS[parsed.data.role]}.` };
}

// ---------------------------------------------------------------------
// Deactivate (active = false) or reactivate (active = true) someone.
// Deactivated users keep all their history; they just can't sign in.
// The app layout signs them out on their next click.
//
// Step 8.4 — two locks, so a deactivated person gets nothing at all:
//   1. The profile (is_active = false): every database rule refuses
//      them from that moment (0006_active_accounts_only.sql).
//   2. Their login in Supabase Auth is blocked too, so they can't even
//      sign in or renew a session (setLoginBlocked below).
// Order matters:
//   deactivate → profile first (the lock that counts), then the login
//   reactivate → login first; if that fails nothing is changed, so the
//                person is never "active" but unable to sign in
// ---------------------------------------------------------------------
export async function setUserActive(
  userId: string,
  active: boolean
): Promise<ActionResult> {
  const me = await requireRole(["admin"]);

  const parsed = StatusChangeSchema.safeParse({ userId, active });
  if (!parsed.success) {
    return { ok: false, error: "That request isn't valid." };
  }
  if (parsed.data.userId === me.id) {
    return { ok: false, error: "You can't deactivate your own account." };
  }

  const supabase = await createClient();

  if (parsed.data.active) {
    // An anonymised account stays closed for good (Step 8.1)
    const { data: person } = await supabase
      .from("profiles")
      .select("anonymised_at")
      .eq("id", parsed.data.userId)
      .maybeSingle();
    if (person?.anonymised_at) {
      return { ok: false, error: "An anonymised account can't be reactivated. Invite the person again instead." };
    }
    // Unblock the login first (see "Order matters" above)
    if (!(await setLoginBlocked(parsed.data.userId, false))) {
      return { ok: false, error: "Their login couldn't be unblocked in Supabase, so nothing was changed. Try again." };
    }
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({ is_active: parsed.data.active })
    .eq("id", parsed.data.userId)
    .select("full_name, email")
    .maybeSingle();

  if (error) {
    console.error("setUserActive failed:", error.message);
    return { ok: false, error: "The change wasn't saved. Try again." };
  }
  if (!data) {
    return { ok: false, error: "That user no longer exists." };
  }

  // Deactivated → now block the login as well. If that fails the
  // database rules still refuse them everything, so it isn't an error.
  if (!parsed.data.active) {
    await setLoginBlocked(parsed.data.userId, true);
  }

  revalidatePath("/admin/users");

  const name = data.full_name || data.email;
  return {
    ok: true,
    message: parsed.data.active
      ? `${name} can sign in again.`
      : `${name} is deactivated and will be signed out.`,
  };
}

// Block (blocked = true) or unblock a login in Supabase Auth. Uses the
// secret key, so it is only ever called after requireRole(["admin"]).
// Returns true when done. Without SUPABASE_SECRET_KEY it skips the
// login quietly (true): the database rules are the lock that counts.
async function setLoginBlocked(userId: string, blocked: boolean): Promise<boolean> {
  if (!hasAdminKey()) return true;
  const { error } = await createAdminClient().auth.admin.updateUserById(userId, {
    ban_duration: blocked ? "876000h" : "none", // ~100 years, or lift it
  });
  if (error) {
    console.error(`${blocked ? "block" : "unblock"} login failed:`, error.code, error.message);
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------
// Invite a new person by email.
//
// What happens:
//   1. Supabase creates the login account and emails an invitation
//      (through your Gmail SMTP, using the "Invite user" template).
//   2. The database trigger handle_new_user() creates their profile
//      as a Viewer, with the name we pass in `data.full_name`.
//   3. We then set the role the admin picked.
// If the person was invited before but never accepted, Supabase simply
// sends the invitation again.
// ---------------------------------------------------------------------
export async function inviteUser(input: {
  email: string;
  fullName: string;
  role: string;
}): Promise<ActionResult> {
  const me = await requireRole(["admin"]);

  if (!hasAdminKey()) {
    return { ok: false, error: "Invitations need SUPABASE_SECRET_KEY. Add it to the environment variables first." };
  }

  const parsed = InviteSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }
  const { email, fullName, role } = parsed.data;

  // 1. Send the invitation (secret-key client: admin API)
  const admin = createAdminClient();
  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName }, // read by the handle_new_user() trigger and the email template
  });
  if (inviteError) {
    return { ok: false, error: inviteErrorMessage(inviteError, email) };
  }
  // The email went out: record it now, even if a later step fails (Step 8.3)
  await audit("user_invited", { actorId: me.id, subjectUserId: invited.user.id, details: { role } });

  // 2. Set name + role on their profile. This uses the ADMIN'S OWN
  //    session, so RLS still checks that the caller really is an admin.
  const supabase = await createClient();
  const { error: profileError } = await supabase
    .from("profiles")
    .update({ full_name: fullName, role, is_active: true })
    .eq("id", invited.user.id);

  if (profileError) {
    console.error("invite profile update failed:", profileError.message);
    revalidatePath("/admin/users");
    return {
      ok: false,
      error: `The invitation was sent, but the role wasn't saved. Set ${fullName}'s role in the list below.`,
    };
  }

  revalidatePath("/admin/users");
  return { ok: true, message: `Invitation sent to ${email} as ${ROLE_LABELS[role]}.` };
}

// ---------------------------------------------------------------------
// Send the invitation email again (for people who haven't accepted)
// ---------------------------------------------------------------------
export async function resendInvite(userId: string): Promise<ActionResult> {
  const me = await requireRole(["admin"]);

  if (!hasAdminKey()) {
    return { ok: false, error: "Invitations need SUPABASE_SECRET_KEY. Add it to the environment variables first." };
  }
  if (!z.uuid().safeParse(userId).success) {
    return { ok: false, error: "That request isn't valid." };
  }

  // Look up their email with the admin's own session (RLS applies)
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("email")
    .eq("id", userId)
    .maybeSingle();
  if (!profile) {
    return { ok: false, error: "That user no longer exists." };
  }

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.inviteUserByEmail(profile.email);
  if (error) {
    if (error.code === "email_exists") {
      revalidatePath("/admin/users");
      return { ok: false, error: `${profile.email} has already accepted the invitation.` };
    }
    return { ok: false, error: inviteErrorMessage(error, profile.email) };
  }

  await audit("invite_resent", { actorId: me.id, subjectUserId: userId }); // Step 8.3
  return { ok: true, message: `Invitation sent again to ${profile.email}.` };
}

// ---------------------------------------------------------------------
// Anonymise someone (GDPR right to erasure)                  Step 8.1
//
// Safety net, in order:
//   1. Admins only (requireRole) — and never yourself
//   2. The account must be DEACTIVATED first (two separate decisions)
//   3. The admin must type the person's name exactly as shown
//   4. The database function anonymise_user() checks 1 + 2 again
//      (supabase/migrations/0002_gdpr.sql)
//
// What happens:
//   a. In the app's database: name → "Former user", email → a
//      placeholder, "@Name" in comments → "@Former user", their
//      notifications / saved filters / reminder history deleted.
//      Tenders, tasks, documents and history stay (business records).
//   b. In Supabase Auth (secret key): the login email is replaced too
//      and the login is blocked for good.
// Can't be undone.
// ---------------------------------------------------------------------
const AnonymiseSchema = z.object({
  userId: z.uuid(),
  confirmation: z.string().trim().max(200),
});

export async function anonymiseUser(userId: string, confirmation: string): Promise<ActionResult> {
  const me = await requireRole(["admin"]);

  const parsed = AnonymiseSchema.safeParse({ userId, confirmation });
  if (!parsed.success) {
    return { ok: false, error: "That request isn't valid." };
  }
  if (parsed.data.userId === me.id) {
    return { ok: false, error: "You can't anonymise your own account." };
  }

  // Who is it? (admin's own session: RLS applies)
  const supabase = await createClient();
  const { data: person } = await supabase
    .from("profiles")
    .select("full_name, email, is_active, anonymised_at")
    .eq("id", parsed.data.userId)
    .maybeSingle();
  if (!person) {
    return { ok: false, error: "That user no longer exists." };
  }
  const name = (person.full_name || person.email).trim();
  if (person.anonymised_at) {
    return { ok: false, error: "This account is already anonymised." };
  }
  if (person.is_active) {
    return { ok: false, error: `Deactivate ${name} first, then anonymise.` };
  }
  // The typed name must match (not case-sensitive, extra spaces ignored)
  const typed = parsed.data.confirmation.replace(/\s+/g, " ").toLowerCase();
  if (typed !== name.replace(/\s+/g, " ").toLowerCase()) {
    return { ok: false, error: `Type “${name}” exactly as shown to confirm.` };
  }

  // a. The app's database (all-or-nothing, inside one database function)
  const { error } = await supabase.rpc("anonymise_user", { p_user_id: parsed.data.userId });
  if (error) {
    console.error("anonymise_user failed:", error.message);
    if (error.message.includes("Deactivate")) return { ok: false, error: `Deactivate ${name} first, then anonymise.` };
    if (error.code === "PGRST202") {
      return { ok: false, error: "The database isn't updated yet: run supabase/migrations/0002_gdpr.sql in Supabase first." };
    }
    return { ok: false, error: "Nothing was changed. Try again." };
  }

  // b. The login account in Supabase Auth
  const loginNote = await anonymiseLogin(parsed.data.userId);
  revalidatePath("/admin/users");

  return {
    ok: true,
    message: loginNote
      ? `${name}'s data was anonymised. ${loginNote}`
      : `${name} has been anonymised. Their history now shows “Former user”.`,
  };
}

// Replace the login email and block the login for good. Returns a note
// for the admin if that couldn't be done (the app data is already safe).
async function anonymiseLogin(userId: string): Promise<string | null> {
  const fallback =
    "To finish, delete their login in Supabase → Authentication → Users (the app's records stay; they'll show “Someone” instead).";
  if (!hasAdminKey()) {
    return `The login account wasn't changed (SUPABASE_SECRET_KEY is missing). ${fallback}`;
  }
  const { error } = await createAdminClient().auth.admin.updateUserById(userId, {
    email: `anonymised-${userId.slice(0, 8)}@example.invalid`, // same placeholder as the profile
    email_confirm: true,                                          // no confirmation email
    user_metadata: { full_name: "Former user" },
    ban_duration: "876000h",                                      // ~100 years: can't sign in
  });
  if (error) {
    console.error("anonymise login failed:", error.code, error.message);
    return `The login account couldn't be changed. ${fallback}`;
  }
  return null;
}
