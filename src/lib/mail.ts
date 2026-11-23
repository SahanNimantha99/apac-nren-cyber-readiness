import "server-only";
import { reserveMail } from "./security-news/mail-budget";
import nodemailer, { type Transporter } from "nodemailer";

// Outgoing email over SMTP. Production uses Resend (smtp.resend.com, see
// .env.production.example); any SMTP provider works the same way.
// Locally, docker compose runs Mailpit: open http://localhost:8025 to read
// every message. Without SMTP_HOST, messages are printed to the console.

let transporter: Transporter | null = null;

function getTransporter() {
  if (!process.env.SMTP_HOST) return null;
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true", // true for port 465; STARTTLS is used on 587
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  return transporter;
}

export type Mail = { subject: string; text: string; html: string };

/** Sends one email. Never throws: a mail failure must not break the user's action. */
export async function sendMail(to: string, mail: Mail) {
  const t = getTransporter();
  if (!t) {
    if (process.env.NODE_ENV === "production") { console.error("Email not sent: SMTP_HOST is not configured."); return false; }
    console.log(`\n=== EMAIL to ${to} ===\nSubject: ${mail.subject}\n\n${mail.text}\n=====================\n`);
    return true;
  }
  try {
    if (process.env.SMTP_HOST?.toLowerCase() === "smtp.resend.com" && !(await reserveMail(false))) return false;
    await t.sendMail({ from: process.env.MAIL_FROM ?? "no-reply@localhost", to, subject: mail.subject, text: mail.text, html: mail.html });
    return true;
  } catch {
    console.error("Email delivery failed.");
    return false;
  }
}

/** Sends the same email to many recipients, one message each (no shared To: list). */
export async function sendMailToAll(recipients: string[], mail: Mail) {
  let sent = 0;
  for (const to of new Set(recipients)) if (await sendMail(to, mail)) sent++;
  return sent;
}
