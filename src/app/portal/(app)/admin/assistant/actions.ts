"use server";
import { audience, fieldNames } from "@/lib/assistant/audience";
import { lockedSettings } from "@/lib/assistant/admission";
import { requireUser } from "@/lib/session";
import { configure } from "@/lib/assistant/configure";
import { encrypt } from "@/lib/crypto";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
export async function saveSettings(form: FormData) {
  const admin = await requireUser(["ADMIN"]);
  let message = "Settings saved.";
  try {
    await configure(admin.id, form, encrypt);
  } catch (e) {
    message =
      e instanceof ZodError
        ? "Enter valid values for all profile limits."
        : e instanceof Prisma.PrismaClientKnownRequestError
          ? "Settings could not be saved."
          : e instanceof Error && e.message.length < 140
            ? e.message
            : "Settings could not be saved.";
  }
  revalidatePath("/portal/admin/assistant");
  redirect(
    "/portal/admin/assistant?profile=" +
      (form.get("profile") === "PAID" ? "PAID" : "FREE") +
      "&message=" +
      encodeURIComponent(message),
  );
}
export async function setAccess(form: FormData) {
  const admin = await requireUser(["ADMIN"]),
    id = String(form.get("id")),
    blocked = form.get("block") === "yes";
  await db.$transaction([
    db.user.update({ where: { id }, data: { aiBlocked: blocked } }),
    db.auditLog.create({
      data: {
        userId: admin.id,
        action: "AI_USER_ACCESS",
        target: id,
        detail: blocked ? "blocked" : "enabled",
      },
    }),
  ]);
  revalidatePath("/portal/admin/assistant");
}

export async function saveAudience(form: FormData) {
  const admin = await requireUser(["ADMIN"]);
  const values = audience(
    Object.fromEntries(fieldNames.map((k) => [k, Number(form.get(k))])),
  );
  values.pauseUntil = values.pauseHours
    ? Date.now() + values.pauseHours * 3600000
    : 0;
  await db.$transaction(async (tx) => {
    const s = await lockedSettings(tx);
    if (String(s.revision) !== form.get("revision"))
      throw Error("Settings changed. Reload before saving.");
    const data = {
      publicEnabled: form.has("publicEnabled"),
      widgetEnabled: form.has("widgetEnabled"),
      audience: values,
    };
    await tx.aiSettings.update({
      where: { id: 1 },
      data: { ...data, revision: { increment: 1 } },
    });
    await tx.auditLog.create({
      data: {
        userId: admin.id,
        action: "AI_AUDIENCE",
        detail: JSON.stringify(data),
      },
    });
  });
  revalidatePath("/portal/admin/assistant");
}
export async function holdAccess(form: FormData) {
  const admin = await requireUser(["ADMIN"]),
    hours = Number(form.get("hours"));
  if (!Number.isInteger(hours) || hours < 0 || hours > 168)
    throw Error("Choose up to 168 hours.");
  const row = await db.aiUsage.findUniqueOrThrow({
    where: { id: String(form.get("event")) },
  });
  const subject = row.anonymous ? row.guestId : row.userId;
  if (!subject) throw Error("This identity expired.");
  const expiresAt = new Date(Date.now() + hours * 3600000);
  await db.$transaction([
    db.aiAccessHold.upsert({
      where: { subject },
      create: { subject, expiresAt },
      update: { expiresAt },
    }),
    db.auditLog.create({
      data: {
        userId: admin.id,
        action: "AI_TEMPORARY_RESTRICTION",
        target: row.id,
        detail: JSON.stringify({ hours }),
      },
    }),
  ]);
  revalidatePath("/portal/admin/assistant");
}
