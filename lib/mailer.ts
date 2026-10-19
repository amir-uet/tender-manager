// =====================================================================
//  lib/mailer.ts                       *** SERVER ONLY ***
//  Sends email through your Gmail account (the same Gmail App Password
//  you put in Supabase for invitations).
//
//  Environment variables (.env.local AND Vercel):
//    SMTP_HOST   smtp.gmail.com
//    SMTP_PORT   465
//    SMTP_USER   your Gmail address
//    SMTP_PASS   the 16-character Gmail App Password (no spaces)
//    SMTP_FROM   optional, e.g.  Tender Manager <you@gmail.com>
//
//  Port 465 = encrypted from the start (Vercel allows it; port 25 is
//  blocked there). Gmail allows about 500 emails a day — plenty, since
//  each person gets at most one reminder email per day.
// =====================================================================

import "server-only";
import nodemailer from "nodemailer";

export function isMailerConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export function createMailer() {
  const port = Number(process.env.SMTP_PORT || 465);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465, // 465 = TLS from the start; 587 upgrades with STARTTLS
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: 10_000, // don't hang the job if Gmail is slow
  });
  const from = process.env.SMTP_FROM || `Tender Manager <${process.env.SMTP_USER}>`;

  return {
    send: (to: string, subject: string, html: string, text: string) =>
      transporter.sendMail({ from, to, subject, html, text }),
    close: () => transporter.close(),
  };
}
