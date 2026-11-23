import type { Prisma } from "@prisma/client";
import { db } from "../db";
import { reserveMail } from "./mail-budget";

export async function enqueue(
  tx: Prisma.TransactionClient,
  event: string,
  subject: string,
  text: string,
) {
  const admins = await tx.user.findMany({
    where: { role: "ADMIN", status: "ACTIVE" },
    select: { id: true },
  });
  const site = new URL(
    "/portal/admin/news",
    process.env.SITE_URL || "http://localhost:3000",
  );
  await tx.newsDelivery.createMany({
    data: admins.map(({ id }) => ({
      event,
      userId: id,
      subject,
      body: text + "\n\nReview in the Admin Portal: " + site.href,
    })),
    skipDuplicates: true,
  });
}

// Resend's HTTPS endpoint accepts the same API key used as its SMTP password.
// Store an immutable payload and key across retries, inside its 24-hour window.
export async function flushNewsMail(now = new Date()) {
  const due = await db.newsDelivery.findMany({
    where: {
      state: { in: ["QUEUED", "RETRY", "SENDING"] },
      retryAt: { lte: now },
    },
    orderBy: { createdAt: "asc" },
    take: 30,
  });
  const deadline = Date.now() + 30000;
  for (const row of due) {
    if (Date.now() >= deadline) break;
    const later = new Date(Date.now() + 15 * 60000);
    const claim = await db.newsDelivery.updateMany({
      where: { id: row.id, state: row.state, retryAt: row.retryAt },
      data: { state: "SENDING", retryAt: later },
    });
    if (!claim.count) continue;
    const done = (state: string, data: Prisma.NewsDeliveryUpdateInput = {}) =>
      db.newsDelivery.update({
        where: { id: row.id },
        data: { state, ...data },
      });
    const admin = await db.user.findFirst({
      where: { id: row.userId, role: "ADMIN", status: "ACTIVE" },
    });
    if (!admin || (row.address && row.address !== admin.email)) {
      await done("CANCELLED");
      continue;
    }
    if (
      row.firstAttempt &&
      now.getTime() - row.firstAttempt.getTime() >= 23 * 3600000
    ) {
      await done("FAILED");
      continue;
    }
    const key =
      process.env.RESEND_API_KEY ||
      (process.env.SMTP_HOST?.toLowerCase() === "smtp.resend.com" &&
        process.env.SMTP_PASS);
    const sender = row.sender || process.env.MAIL_FROM;
    if (!key || !sender) {
      await done("RETRY");
      continue;
    }
    if (!(await reserveMail(true))) {
      await done("QUEUED", { retryAt: new Date(Date.now() + 3600000) });
      continue;
    }
    await done("SENDING", {
      address: admin.email,
      sender,
      attempts: { increment: 1 },
      firstAttempt: row.firstAttempt ?? now,
    });
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
          "Idempotency-Key": "nren-news/" + row.id,
        },
        body: JSON.stringify({
          from: sender,
          to: [admin.email],
          subject: row.subject,
          text: row.body,
        }),
      });
      await response.body?.cancel();
      if (response.ok) await done("SENT", { sentAt: new Date() });
      else
        await done(
          response.status === 429 || response.status >= 500
            ? "RETRY"
            : "FAILED",
        );
    } catch {
      await done("RETRY");
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}
