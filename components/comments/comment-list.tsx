// =====================================================================
//  components/comments/comment-list.tsx
//  The Comments tab of a tender.
//
//    • Box at the top to start a new conversation (not for viewers)
//    • Conversations, newest first; replies under each, oldest first
//    • Reply    anyone but viewers (pre-fills "@Name " so the person
//               you answer gets notified — delete it if you like)
//    • Edit     your own comments ("edited" is shown afterwards)
//    • Delete   your own comments; admins can delete any
//
//  Each comment has an anchor (#comment-<id>) so links in emails jump
//  straight to it; the linked comment is lightly highlighted.
//
//  STEP 9.1 CHANGE: Reply / Edit / Delete are 32 px tall buttons, so
//  they are easy to tap on a phone.
// =====================================================================
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CommentBody } from "@/components/comments/comment-body";
import { CommentComposer } from "@/components/comments/comment-composer";
import { PersonAvatar } from "@/components/comments/person-avatar";
import { deleteComment } from "@/app/(app)/tenders/comment-actions";
import { formatDateTime } from "@/lib/dates";
import { mentionName, type MentionPerson } from "@/lib/mentions";
import { timeAgo } from "@/lib/notifications";

export type CommentItem = {
  id: string;
  parent_id: string | null;
  body: string;
  mentions: string[];
  created_at: string;
  edited_at: string | null;
  author: MentionPerson | null; // null = the author's account is gone
};

type Me = { id: string; role: string };

type Props = {
  tenderId: string;
  comments: CommentItem[];  // all comments of the tender, oldest first
  people: MentionPerson[];  // active people (for mentions and names)
  me: Me;
  now: string;              // "now" from the server, so times match on screen
};

// What one comment needs to know, passed down the tree
type Ctx = {
  tenderId: string;
  me: Me;
  now: Date;
  canComment: boolean;
  mentionable: MentionPerson[];        // everyone except me
  nameOf: (id: string) => string | null;
};

// Reply / Edit / Delete under each comment (Step 9.1: 32 px tall)
const ACTION_BUTTON =
  "inline-flex min-h-8 items-center rounded-md px-2 outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

export function CommentList({ tenderId, comments, people, me, now }: Props) {
  const canComment = me.role !== "viewer";
  const byId = new Map(people.map((p) => [p.id, p]));
  const ctx: Ctx = {
    tenderId,
    me,
    now: new Date(now),
    canComment,
    mentionable: people.filter((p) => p.id !== me.id),
    nameOf: (id) => {
      const p = byId.get(id);
      return p ? mentionName(p) : null;
    },
  };

  // Group into conversations: first comment + its replies
  const threads = comments
    .filter((c) => !c.parent_id)
    .reverse() // newest conversation first
    .map((top) => ({ top, replies: comments.filter((c) => c.parent_id === top.id) }));

  return (
    <section aria-labelledby="comments-heading" className="max-w-3xl">
      <div className="mb-4">
        <h2 id="comments-heading" className="text-base font-semibold">Comments</h2>
        <p className="text-sm text-muted-foreground">
          {comments.length === 0 ? "No comments yet" : `${comments.length} ${comments.length === 1 ? "comment" : "comments"}`}
        </p>
      </div>

      {canComment && (
        <div className="mb-6 rounded-lg border bg-background p-4">
          <CommentComposer tenderId={tenderId} people={ctx.mentionable} />
        </div>
      )}

      {threads.length === 0 ? (
        <div className="rounded-lg border border-dashed bg-background px-6 py-10 text-center">
          <p className="font-medium">Discuss this bid here</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Questions, decisions and updates stay with the tender instead of in email threads.
            {canComment && " Type @ to bring someone in — they get a notification and an email."}
          </p>
        </div>
      ) : (
        <ul className="space-y-4">
          {threads.map((t) => (
            <Thread key={t.top.id} ctx={ctx} top={t.top} replies={t.replies} />
          ))}
        </ul>
      )}
    </section>
  );
}

// One conversation: the first comment, its replies, and the reply box
function Thread({ ctx, top, replies }: { ctx: Ctx; top: CommentItem; replies: CommentItem[] }) {
  // null = reply box closed; otherwise the text to start with
  const [replyStart, setReplyStart] = useState<string | null>(null);

  // Replying pre-fills "@Name " of the person you answer (not yourself)
  function startReply(to: CommentItem) {
    const name = to.author && to.author.id !== ctx.me.id ? ctx.nameOf(to.author.id) : null;
    setReplyStart(name ? `@${name} ` : "");
  }

  return (
    <li className="rounded-lg border bg-background p-4">
      <CommentView ctx={ctx} comment={top} replyCount={replies.length} onReply={() => startReply(top)} />

      {(replies.length > 0 || replyStart !== null) && (
        <ul className="mt-4 space-y-4 border-l-2 pl-4 sm:ml-4">
          {replies.map((r) => (
            <li key={r.id}>
              <CommentView ctx={ctx} comment={r} replyCount={0} onReply={() => startReply(r)} />
            </li>
          ))}
          {replyStart !== null && (
            <li>
              <CommentComposer
                // a new key re-creates the box with the new starting text
                key={replyStart}
                tenderId={ctx.tenderId}
                people={ctx.mentionable}
                parentId={top.id}
                initialBody={replyStart}
                autoFocus
                onDone={() => setReplyStart(null)}
              />
            </li>
          )}
        </ul>
      )}
    </li>
  );
}

// One comment: who, when, text, and its actions
function CommentView({
  ctx,
  comment: c,
  replyCount,
  onReply,
}: {
  ctx: Ctx;
  comment: CommentItem;
  replyCount: number;
  onReply: () => void;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Viewers can't change comments (not even ones they wrote back when
  // they had a higher role) — the same rule the server applies
  const mine = c.author?.id === ctx.me.id && ctx.canComment;
  const canEdit = mine;
  const canDelete = mine || ctx.me.role === "admin";
  const authorName = c.author ? mentionName(c.author) : "Former user";
  const mentionNames = c.mentions.map(ctx.nameOf).filter((n): n is string => !!n);

  function remove() {
    startTransition(async () => {
      const result = await deleteComment(c.id);
      if (result.ok) {
        toast.success(result.message);
        setConfirmOpen(false);
        router.refresh();
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    <article
      id={`comment-${c.id}`}
      // scroll-mt: room for the sticky header when jumping to #comment-...
      // target:  highlight when opened from an email link
      className="-m-2 flex scroll-mt-24 gap-3 rounded-md p-2 target:bg-primary/5"
    >
      <PersonAvatar person={c.author} />

      <div className="min-w-0 flex-1">
        <header className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="font-medium">{authorName}</span>
          <time dateTime={c.created_at} title={formatDateTime(c.created_at)} className="text-xs text-muted-foreground">
            {timeAgo(c.created_at, ctx.now)}
          </time>
          {c.edited_at && (
            <span className="text-xs text-muted-foreground" title={`Edited ${formatDateTime(c.edited_at)}`}>
              · edited
            </span>
          )}
        </header>

        {editing ? (
          <div className="mt-2">
            <CommentComposer
              tenderId={ctx.tenderId}
              people={ctx.mentionable}
              editing={{ id: c.id, body: c.body }}
              autoFocus
              onDone={() => setEditing(false)}
            />
          </div>
        ) : (
          <>
            <div className="mt-1">
              <CommentBody body={c.body} mentionNames={mentionNames} />
            </div>

            {(ctx.canComment || canEdit || canDelete) && (
              // Step 9.1: each action is a 32 px tall button (easy to tap on a
              // phone); -ml-2 keeps the first word lined up with the text
              <div className="mt-0.5 -ml-2 flex gap-1 text-xs font-medium text-muted-foreground">
                {ctx.canComment && (
                  <button type="button" onClick={onReply} className={ACTION_BUTTON}>
                    Reply
                  </button>
                )}
                {canEdit && (
                  <button type="button" onClick={() => setEditing(true)} className={ACTION_BUTTON}>
                    Edit
                  </button>
                )}
                {canDelete && (
                  <button type="button" onClick={() => setConfirmOpen(true)} className={cn(ACTION_BUTTON, "hover:text-destructive")}>
                    Delete
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {canDelete && (
        <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Delete this comment?</DialogTitle>
              <DialogDescription>
                {replyCount > 0
                  ? `Its ${replyCount} ${replyCount === 1 ? "reply" : "replies"} will be deleted too. This can't be undone.`
                  : "This can't be undone."}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
              <Button variant="destructive" disabled={isPending} onClick={remove}>
                {isPending ? "Deleting..." : "Delete comment"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </article>
  );
}
