// =====================================================================
//  components/comments/comment-body.tsx
//  Shows a comment's text with @mentions highlighted. Line breaks are
//  kept. React escapes the text, so nothing typed can run as code.
// =====================================================================

import { splitMentions } from "@/lib/mentions";

export function CommentBody({ body, mentionNames }: { body: string; mentionNames: string[] }) {
  return (
    <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">
      {splitMentions(body, mentionNames).map((part, i) =>
        part.mention ? (
          <span key={i} className="rounded-sm bg-primary/10 px-0.5 font-medium text-primary">
            {part.text}
          </span>
        ) : (
          <span key={i}>{part.text}</span>
        )
      )}
    </p>
  );
}
