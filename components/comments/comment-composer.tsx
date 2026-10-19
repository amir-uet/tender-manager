// =====================================================================
//  components/comments/comment-composer.tsx
//  The box for writing a comment. Three uses:
//    new comment   (top of the Comments tab)     button "Comment"
//    reply         (under a thread)              button "Reply"
//    edit          (in place of a comment)       button "Save"
// =====================================================================
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MentionTextarea } from "@/components/comments/mention-textarea";
import { addComment, updateComment } from "@/app/(app)/tenders/comment-actions";
import type { MentionPerson } from "@/lib/mentions";

type Props = {
  tenderId: string;
  people: MentionPerson[];             // who can be mentioned
  parentId?: string;                   // reply to this thread
  editing?: { id: string; body: string };
  initialBody?: string;                // e.g. "@Sara Khan " when replying to Sara
  autoFocus?: boolean;
  onDone?: () => void;                 // reply/edit: close the box (also on Cancel)
};

export function CommentComposer({ tenderId, people, parentId, editing, initialBody, autoFocus, onDone }: Props) {
  const router = useRouter();
  const [body, setBody] = useState(editing?.body ?? initialBody ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const mode = editing ? "edit" : parentId ? "reply" : "new";
  const boxId = editing ? `edit-${editing.id}` : parentId ? `reply-${parentId}` : "new-comment";
  const unchanged = editing ? body.trim() === editing.body.trim() : false;

  function submit() {
    if (isPending || !body.trim() || unchanged) return;
    setError(null);
    startTransition(async () => {
      const result = editing
        ? await updateComment({ commentId: editing.id, body })
        : await addComment({ tenderId, parentId: parentId ?? null, body });
      if (result.ok) {
        toast.success(result.message);
        setBody("");
        onDone?.();
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="space-y-2"
    >
      <MentionTextarea
        id={boxId}
        value={body}
        onChange={setBody}
        people={people}
        label={mode === "edit" ? "Edit comment" : mode === "reply" ? "Write a reply" : "Write a comment"}
        placeholder={mode === "reply" ? "Write a reply..." : "Write a comment... Type @ to mention someone"}
        autoFocus={autoFocus}
        disabled={isPending}
        onSubmit={submit}
      />

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2">
        {/* Keyboard tip: only useful with a keyboard, so desktop only */}
        <p className="mr-auto hidden text-xs text-muted-foreground sm:block">Ctrl + Enter to {mode === "edit" ? "save" : "post"}</p>
        {onDone && (
          <Button type="button" variant="ghost" size="sm" disabled={isPending} onClick={onDone}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" disabled={isPending || !body.trim() || unchanged}>
          {isPending ? "Saving..." : mode === "edit" ? "Save" : mode === "reply" ? "Reply" : "Comment"}
        </Button>
      </div>
    </form>
  );
}
