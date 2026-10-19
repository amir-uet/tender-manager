// =====================================================================
//  lib/mention-email.ts
//  The email someone gets when they are @mentioned in a comment.
//  Same look as the daily reminder email: plain HTML with inline
//  styles (email apps ignore stylesheets) plus a plain-text version.
// =====================================================================

// Escape text before putting it into HTML
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function buildMentionEmail(opts: {
  recipientName: string;
  authorName: string;
  tender: { reference_no: string; title: string };
  body: string; // the comment text
  link: string; // straight to the comment
}): { subject: string; html: string; text: string } {
  const { recipientName, authorName, tender, link } = opts;
  // Long comments are shortened; the button opens the full conversation
  const body = opts.body.length > 600 ? `${opts.body.slice(0, 600).trimEnd()}…` : opts.body;

  const subject = `${authorName} mentioned you on ${tender.reference_no}`;

  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#17201d;">
    <p style="font-size:15px;margin:0 0 4px;">Hi ${esc(recipientName)},</p>
    <p style="font-size:14px;color:#5a6964;margin:0;">
      <strong style="color:#17201d;">${esc(authorName)}</strong> mentioned you in a comment on
      <strong style="color:#17201d;">${esc(tender.reference_no)} · ${esc(tender.title)}</strong>:
    </p>
    <div style="margin:16px 0 0;padding:12px 14px;border-left:3px solid #7fd1b4;background:#f3f6f5;font-size:14px;line-height:1.5;white-space:pre-wrap;">${esc(body)}</div>
    <p style="margin:24px 0 0;"><a href="${link}" style="background:#1c5d4e;color:#ffffff;padding:10px 16px;border-radius:6px;text-decoration:none;font-size:14px;font-weight:bold;display:inline-block;">Open the conversation</a></p>
    <p style="font-size:12px;color:#5a6964;margin:24px 0 0;">You get this because email notifications are on in your profile. Turn them off any time under Profile → Email me reminders and mentions.</p>
  </div>`;

  const text = `Hi ${recipientName},\n\n${authorName} mentioned you in a comment on ${tender.reference_no} · ${tender.title}:\n\n${body}\n\nOpen the conversation: ${link}\n\nTurn these emails off under Profile → Email me reminders and mentions.`;

  return { subject, html, text };
}
