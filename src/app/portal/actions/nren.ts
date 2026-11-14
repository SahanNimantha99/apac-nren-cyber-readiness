"use server";

import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { newToken } from "@/lib/crypto";
import { db } from "@/lib/db";
import { emails } from "@/lib/emails";
import { sendMail } from "@/lib/mail";
import { BCRYPT_COST } from "@/lib/passwords";
import { requireNrenUser, revokeSessions } from "@/lib/session";
import type { FormState } from "./auth";

// Actions for an NREN's own approver. Every query is scoped to the approver's NREN.

async function requireApprover() {
  const user = await requireNrenUser();
  if (user.role !== "APPROVER") throw new Error("Only the NREN approver can do this.");
  return user;
}

const inviteSchema = z.object({
  name: z.string().trim().min(2, "Enter a name.").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email.").max(200),
  role: z.enum(["EDITOR", "APPROVER"]).catch("EDITOR"),
});

/** Approver invites a team member. The account is active; the invitee sets a password from the emailed link. */
export async function inviteEditor(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireApprover();
  const parsed = inviteSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, email, role } = parsed.data;
  if (await db.user.findUnique({ where: { email } })) return { error: "A user with this email already exists." };

  const { token, hash } = newToken();
  const user = await db.user.create({
    data: {
      email,
      name,
      role,
      status: "ACTIVE",
      nrenId: me.nren.id,
      passwordHash: await bcrypt.hash(randomBytes(24).toString("hex"), BCRYPT_COST), // unusable until they choose one
      resetTokenHash: hash,
      resetExpires: new Date(Date.now() + 7 * 24 * 3600_000),
    },
  });
  await sendMail(email, emails.invitation(name, me.name, me.nren.name, role, token));
  await audit(me.id, "team.invited", email, { role, nren: me.nren.name, userId: user.id });
  revalidatePath("/portal/team");
  return { ok: `Invitation sent to ${email}.` };
}

export async function setMemberStatus(form: FormData) {
  const me = await requireApprover();
  const id = String(form.get("id"));
  const status = form.get("status") === "ACTIVE" ? "ACTIVE" : "DISABLED";
  const target = await db.user.findUnique({ where: { id } });
  if (!target || target.nrenId !== me.nren.id || target.id === me.id || !["EDITOR", "APPROVER"].includes(target.role)) return;
  await db.user.update({ where: { id }, data: { status } });
  if (status === "DISABLED") await revokeSessions(id);
  await audit(me.id, status === "ACTIVE" ? "team.enabled" : "team.disabled", target.email);
  revalidatePath("/portal/team");
}

export async function setConsent(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireApprover();
  const consent = String(form.get("consent"));
  if (!["NAMED", "ANONYMISED", "HIDDEN"].includes(consent)) return { error: "Choose an option." };
  await db.nren.update({ where: { id: me.nren.id }, data: { consent } });
  await audit(me.id, "nren.consent", me.nren.name, { from: me.nren.consent, to: consent });
  revalidatePath("/portal/consent");
  return { ok: "Saved. The public site now uses this choice." };
}
