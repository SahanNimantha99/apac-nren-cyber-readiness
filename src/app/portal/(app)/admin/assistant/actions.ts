"use server";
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
