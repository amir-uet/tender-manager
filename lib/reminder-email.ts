// =====================================================================
//  lib/reminder-email.ts
//  Builds the ONE daily email each person gets: a short digest of their
//  deadlines and tasks, most urgent first. Plain HTML with inline styles
//  (email apps ignore stylesheets) plus a plain-text version.
// =====================================================================

import type { Reminder } from "@/lib/reminders";

// Escape text before putting it into HTML
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function linkFor(r: Reminder, siteUrl: string): string {
  return r.entityType === "task" ? `${siteUrl}/tenders/${r.tenderId}?tab=tasks` : `${siteUrl}/tenders/${r.tenderId}`;
}

export function buildReminderEmail(opts: {
  name: string;
  reminders: Reminder[];
  siteUrl: string;
  dateLabel: string; // "19 Oct 2026"
}): { subject: string; html: string; text: string } {
  const { name, reminders, siteUrl, dateLabel } = opts;
  const deadlines = reminders.filter((r) => r.entityType === "tender");
  const tasks = reminders.filter((r) => r.entityType === "task");

  // Subject names the most urgent item, so it's useful in the inbox list
  const first = reminders[0];
  const more = reminders.length - 1;
  const subject = `${first.title}: ${first.body}${more > 0 ? ` (+${more} more)` : ""}`;

  const section = (heading: string, items: Reminder[]) =>
    items.length === 0
      ? ""
      : `<h3 style="font-size:14px;margin:24px 0 8px;color:#17201d;">${heading}</h3>
         <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">
           ${items
             .map((r) => {
               const urgent = r.daysLeft <= 1;
               return `<tr><td style="padding:10px 0;border-top:1px solid #dce3e0;">
                 <div style="font-size:13px;font-weight:bold;color:${urgent ? "#b91c1c" : "#17201d"};">${esc(r.title)}</div>
                 <a href="${linkFor(r, siteUrl)}" style="font-size:14px;color:#1c5d4e;text-decoration:none;">${esc(r.body)}</a>
               </td></tr>`;
             })
             .join("")}
         </table>`;

  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#17201d;">
    <p style="font-size:15px;margin:0 0 4px;">Good morning ${esc(name)},</p>
    <p style="font-size:14px;color:#5a6964;margin:0;">Here's what needs your attention today, ${esc(dateLabel)}.</p>
    ${section("Tender deadlines", deadlines)}
    ${section("Your tasks", tasks)}
    <p style="margin:28px 0 0;"><a href="${siteUrl}/tasks" style="background:#1c5d4e;color:#ffffff;padding:10px 16px;border-radius:6px;text-decoration:none;font-size:14px;font-weight:bold;display:inline-block;">Open My tasks</a></p>
    <p style="font-size:12px;color:#5a6964;margin:24px 0 0;">You get this because email reminders are on in your profile. Turn them off any time under Profile → Email me reminders and mentions.</p>
  </div>`;

  const lines = (heading: string, items: Reminder[]) =>
    items.length === 0 ? "" : `\n${heading}\n${items.map((r) => `- ${r.title}: ${r.body}\n  ${linkFor(r, siteUrl)}`).join("\n")}\n`;
  const text = `Good morning ${name},\n\nHere's what needs your attention today, ${dateLabel}.\n${lines("Tender deadlines", deadlines)}${lines("Your tasks", tasks)}\nMy tasks: ${siteUrl}/tasks\n\nTurn these emails off under Profile → Email me reminders and mentions.`;

  return { subject, html, text };
}
