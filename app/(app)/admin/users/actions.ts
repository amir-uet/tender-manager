// =====================================================================
//  app/(app)/admin/users/actions.ts
//  Server Actions behind the Users page:
//    - updateUserRole   change a role               (Step 3)
//    - setUserActive    deactivate / reactivate     (Step 3)
//    - inviteUser       send an invitation email    (Step 4, new)
//    - resendInvite     send the invitation again   (Step 4, new)
//
//  Protection, outermost first:
//    1. requireRole(["admin"])  → non-admins are turned away
//    2. Self-check              → an admin can't demote or lock out
//                                 themselves
//    3. Database RLS            → Postgres refuses non-admin changes
//  The secret-key admin client is used ONLY for the invite email,
//  after step 1 has confirmed the caller is an admin.
//
//  Each action returns { ok, message } or { ok: false, error } so the
//  page can show a toast instead of crashing.
// =====================================================================
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminKey } from "@/lib/supabase/admin";
import { ROLE_LABELS, ROLE_ORDER, type UserRole } from "@/lib/roles";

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

  revalidatePath("/admin/users");

  const name = data.full_name || data.email;
  return {
    ok: true,
    message: parsed.data.active
      ? `${name} can sign in again.`
      : `${name} is deactivated and will be signed out.`,
  };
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
  await requireRole(["admin"]);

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
  await requireRole(["admin"]);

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

  return { ok: true, message: `Invitation sent again to ${profile.email}.` };
}
