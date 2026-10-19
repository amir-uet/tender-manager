// =====================================================================
//  app/(app)/tenders/comment-actions.ts
//  Server Actions for comments on a tender.
//
//    addComment()     post a comment or a reply           (not viewers)
//    updateComment()  edit your OWN comment
//    deleteComment()  delete your own comment (admins: any comment)
//
//  @MENTIONS
//    The server works out who was mentioned from the text ("@Name") —
//    it never trusts a list sent by the browser. Mentioned people get:
//      • a bell notification — made by a database trigger when the
//        comment is saved (for edits: added here, see notifyNewMentions)
//      • an email, unless they turned emails off in their profile.
//        Sent with after(), i.e. AFTER the page has its answer, so a
//        slow Gmail never makes posting feel slow.
//
//  Replies are one level deep: replying to a reply joins the same
//  thread (the reply hangs under the first comment of the thread).
// =====================================================================
"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminKey } from "@/lib/supabase/admin";
import { createMailer, isMailerConfigured } from "@/lib/mailer";
import { buildMentionEmail } from "@/lib/mention-email";
import { findMentions, mentionName, type MentionPerson } from "@/lib/mentions";

export type CommentResult = { ok: true; message: string } | { ok: false; error: string };

const EDITOR_ROLES = ["admin", "manager", "member"] as const;

const BodySchema = z
  .string()
  .trim()
  .min(1, "Write something first.")
  .max(5000, "Keep comments under 5,000 characters.");

const AddSchema = z.object({
  tenderId: z.uuid(),
  parentId: z.uuid().nullable(),
  body: BodySchema,
});

const UpdateSchema = z.object({
  commentId: z.uuid(),
  body: BodySchema,
});

type Recipient = MentionPerson & { notify_email: boolean };
type TenderInfo = { id: string; reference_no: string; title: string };

// Everyone who can be mentioned: active, not anonymised
async function loadPeople(supabase: Awaited<ReturnType<typeof createClient>>): Promise<Recipient[]> {
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, email, notify_email")
    .eq("is_active", true)
    .is("anonymised_at", null);
  return (data ?? []) as Recipient[];
}

// The app's address, for links in emails
async function siteUrl(): Promise<string> {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  const h = await headers();
  return (h.get("origin") ?? `https://${h.get("host")}`).replace(/\/$/, "");
}

// Email the mentioned people (runs after the response is sent)
function emailMentions(opts: {
  recipients: Recipient[];
  authorName: string;
  tender: TenderInfo;
  body: string;
  link: string;
}) {
  const wanted = opts.recipients.filter((r) => r.notify_email);
  if (wanted.length === 0 || !isMailerConfigured()) return;

  after(async () => {
    const mailer = createMailer();
    try {
      for (const r of wanted) {
        const { subject, html, text } = buildMentionEmail({
          recipientName: mentionName(r),
          authorName: opts.authorName,
          tender: opts.tender,
          body: opts.body,
          link: opts.link,
        });
        try {
          await mailer.send(r.email, subject, html, text);
        } catch (err) {
          // One failed email must not stop the others
          console.error("mention email failed:", r.email, err instanceof Error ? err.message : err);
        }
      }
    } finally {
      mailer.close();
    }
  });
}

// ---------------------------------------------------------------------
// Post a comment (parentId = null) or a reply
// ---------------------------------------------------------------------
export async function addComment(input: z.input<typeof AddSchema>): Promise<CommentResult> {
  const me = await requireRole([...EDITOR_ROLES]);

  const parsed = AddSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "That comment isn't valid." };
  const { tenderId, parentId, body } = parsed.data;

  const supabase = await createClient();

  const { data: tender } = await supabase
    .from("tenders")
    .select("id, reference_no, title")
    .eq("id", tenderId)
    .maybeSingle();
  if (!tender) return { ok: false, error: "That tender doesn't exist any more." };

  // A reply joins the thread of the comment it answers
  let threadId: string | null = null;
  if (parentId) {
    const { data: parent } = await supabase
      .from("comments")
      .select("id, tender_id, parent_id")
      .eq("id", parentId)
      .maybeSingle();
    if (!parent || parent.tender_id !== tenderId) return { ok: false, error: "That comment was deleted. Refresh the page." };
    threadId = parent.parent_id ?? parent.id;
  }

  // Who was mentioned (never yourself)
  const people = await loadPeople(supabase);
  const mentionIds = findMentions(body, people).filter((id) => id !== me.id);

  // RLS: viewers can't comment, and author_id must be you.
  // The database trigger adds a bell notification per mention.
  const { data: saved, error } = await supabase
    .from("comments")
    .insert({ tender_id: tenderId, parent_id: threadId, body, author_id: me.id, mentions: mentionIds })
    .select("id")
    .single();

  if (error || !saved) {
    if (error?.code === "42501") return { ok: false, error: "You can't comment on tenders." };
    console.error("addComment failed:", error?.code, error?.message);
    return { ok: false, error: "The comment wasn't posted. Try again." };
  }

  emailMentions({
    recipients: people.filter((p) => mentionIds.includes(p.id)),
    authorName: mentionName(me),
    tender,
    body,
    link: `${await siteUrl()}/tenders/${tenderId}?tab=comments#comment-${saved.id}`,
  });

  revalidatePath(`/tenders/${tenderId}`);
  const n = mentionIds.length;
  return {
    ok: true,
    message: `${threadId ? "Reply" : "Comment"} posted${n > 0 ? ` and ${n} ${n === 1 ? "person" : "people"} notified` : ""}.`,
  };
}

// ---------------------------------------------------------------------
// Edit your own comment
// ---------------------------------------------------------------------
export async function updateComment(input: z.input<typeof UpdateSchema>): Promise<CommentResult> {
  const me = await requireRole([...EDITOR_ROLES]);

  const parsed = UpdateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "That comment isn't valid." };
  const { commentId, body } = parsed.data;

  const supabase = await createClient();

  const { data: old } = await supabase
    .from("comments")
    .select("id, tender_id, author_id, mentions, tender:tenders!comments_tender_id_fkey(id, reference_no, title)")
    .eq("id", commentId)
    .maybeSingle();
  if (!old) return { ok: false, error: "That comment was deleted. Refresh the page." };
  if (old.author_id !== me.id) return { ok: false, error: "You can only edit your own comments." };

  const people = await loadPeople(supabase);
  const mentionIds = findMentions(body, people).filter((id) => id !== me.id);

  // RLS: only the author can update
  const { data: updated, error } = await supabase
    .from("comments")
    .update({ body, mentions: mentionIds, edited_at: new Date().toISOString() })
    .eq("id", commentId)
    .select("id");

  if (error || !updated || updated.length === 0) {
    console.error("updateComment failed:", error?.code, error?.message);
    return { ok: false, error: "The comment wasn't saved. Try again." };
  }

  // People mentioned for the FIRST time in this edit get notified too.
  // The database trigger only runs for new comments, and people can't
  // write each other's notifications, so the secret-key client adds them.
  const before = new Set((old.mentions ?? []) as string[]);
  const added = people.filter((p) => mentionIds.includes(p.id) && !before.has(p.id));
  const tender = old.tender as unknown as TenderInfo | null;

  if (added.length > 0 && tender) {
    if (hasAdminKey()) {
      const { error: notifyError } = await createAdminClient()
        .from("notifications")
        .insert(
          added.map((p) => ({
            user_id: p.id,
            tender_id: tender.id,
            kind: "mention",
            title: "You were mentioned in a comment",
            body: body.slice(0, 200),
          }))
        );
      if (notifyError) console.error("updateComment notifications failed:", notifyError.message);
    }
    emailMentions({
      recipients: added,
      authorName: mentionName(me),
      tender,
      body,
      link: `${await siteUrl()}/tenders/${tender.id}?tab=comments#comment-${commentId}`,
    });
  }

  revalidatePath(`/tenders/${old.tender_id}`);
  return { ok: true, message: "Comment updated." };
}

// ---------------------------------------------------------------------
// Delete a comment (and its replies). Own comments; admins: any.
// ---------------------------------------------------------------------
export async function deleteComment(commentId: string): Promise<CommentResult> {
  await requireRole([...EDITOR_ROLES]);
  if (!z.uuid().safeParse(commentId).success) return { ok: false, error: "That comment doesn't exist." };

  const supabase = await createClient();

  // RLS decides: your own comment, or any comment if you're an admin.
  // Replies are removed with it (on delete cascade).
  const { data: deleted, error } = await supabase
    .from("comments")
    .delete()
    .eq("id", commentId)
    .select("tender_id");

  if (error) {
    console.error("deleteComment failed:", error.code, error.message);
    return { ok: false, error: "The comment wasn't deleted. Try again." };
  }
  if (!deleted || deleted.length === 0) return { ok: false, error: "You can't delete this comment." };

  revalidatePath(`/tenders/${deleted[0].tender_id}`);
  return { ok: true, message: "Comment deleted." };
}
