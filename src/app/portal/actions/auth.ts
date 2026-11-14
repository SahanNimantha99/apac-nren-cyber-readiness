"use server";

import bcrypt from "bcryptjs";
import { authenticator } from "otplib";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { decrypt, encrypt, hashToken, newToken } from "@/lib/crypto";
import { db } from "@/lib/db";
import { emails } from "@/lib/emails";
import { sendMail, sendMailToAll } from "@/lib/mail";
import { BCRYPT_COST, passwordSchema } from "@/lib/passwords";
import { createSession, destroySession, readSession } from "@/lib/session";

export type FormState = { error?: string; ok?: string } | undefined;

const MAX_FAILED = 5; // password or 2FA failures before a temporary lock
const LOCK_MINUTES = 15;
const RESET_HOURS = 1;
authenticator.options = { window: 1 }; // accept the previous/next 30 s code for clock drift

const signupSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your full name.").max(120),
    email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(200),
    jobTitle: z.string().trim().min(2, "Enter your job role.").max(120),
    phone: z.string().trim().max(40).optional(),
    nrenId: z.string().optional(),
    newNrenName: z.string().trim().max(120).optional(),
    newNrenCountry: z.string().trim().max(80).optional(),
    role: z.enum(["EDITOR", "APPROVER", "VIEWER"]),
    organization: z.string().trim().max(200).optional(),
    note: z.string().trim().max(1000).optional(),
    password: passwordSchema,
    confirm: z.string(),
    consent: z.literal("on", { message: "Please confirm you are authorised to request this access." }),
  })
  .refine((d) => d.password === d.confirm, { message: "Passwords do not match.", path: ["confirm"] })
  .refine((d) => d.role === "VIEWER" || (d.nrenId && d.nrenId !== "NEW") || (d.newNrenName && d.newNrenCountry), {
    message: "Choose your NREN, or enter its name and country.",
  })
  .refine(d => d.role !== "VIEWER" || ((d.organization?.length ?? 0) >= 2 && !!d.note?.trim()), { message: "Enter your organisation and reason for requesting Project Viewer access." });

async function registerFailure(user: { id: string; email: string; failedLogins: number }) {
  const updated = await db.user.update({where:{id:user.id},data:{failedLogins:{increment:1}}});
  const lock = updated.failedLogins >= MAX_FAILED;
  if(lock) await db.user.update({where:{id:user.id},data:{lockedUntil:new Date(Date.now()+LOCK_MINUTES*60_000)}});
  if (lock) await audit(user.id, "user.locked", user.email);
  return lock;
}

// ---------------- Sign-up ----------------

export async function signup(_: FormState, form: FormData): Promise<FormState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  if (await db.user.findUnique({ where: { email: d.email } })) {
    return { error: "An account with this email already exists. Try signing in or resetting your password." };
  }
  const viewer = d.role === "VIEWER";
  const isNew = !d.nrenId || d.nrenId === "NEW";
  const nren = viewer || isNew ? null : await db.nren.findUnique({ where: { id: d.nrenId } });
  if (!viewer && !isNew && !nren) return { error: "Choose your NREN from the list." };

  const user = await db.user.create({
    data: {
      email: d.email,
      name: d.name,
      jobTitle: d.jobTitle,
      phone: d.phone || null,
      role: d.role,
      status: "PENDING", // cannot sign in until an admin approves
      nrenId: nren?.id ?? null,
      requestedNren: viewer ? d.organization! : isNew ? `${d.newNrenName} (${d.newNrenCountry})` : null,
      signupNote: d.note || null,
      passwordHash: await bcrypt.hash(d.password, BCRYPT_COST),
    },
  });
  await audit(user.id, "user.signup", user.email, { role: d.role, nren: viewer ? d.organization : nren?.name ?? d.newNrenName });

  const admins = await db.user.findMany({ where: { role: "ADMIN", status: "ACTIVE" }, select: { email: true } });
  await sendMailToAll(
    admins.map((a) => a.email),
    emails.newSignupForAdmin({ name: d.name, email: d.email, jobTitle: d.jobTitle, nren: viewer ? d.organization! : nren?.name ?? `${d.newNrenName} (${d.newNrenCountry}, new)`, role: d.role }),
  );
  await sendMail(d.email, emails.signupReceived(d.name, d.role));
  redirect("/portal/signup/done");
}

// ---------------- Sign-in: password, then TOTP ----------------

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const pw = String(form.get("password") ?? "");
  const generic = { error: "Incorrect email or password." };

  const user = await db.user.findUnique({ where: { email } });
  if (!user) {
    await bcrypt.compare(pw, "$2a$12$abcdefghijklmnopqrstuuR0c7mHnKZ4pS8bS0eF6W2kq9G1zq3y"); // equal timing, no user enumeration
    return generic;
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return { error: `Account locked after repeated failed attempts. Try again after ${user.lockedUntil.toLocaleTimeString()} or reset your password.` };
  }
  if(user.lockedUntil && user.lockedUntil <= new Date()) await db.user.updateMany({where:{id:user.id,lockedUntil:user.lockedUntil},data:{failedLogins:0,lockedUntil:null}});
  if (!(await bcrypt.compare(pw, user.passwordHash))) {
    await registerFailure(user);
    return generic;
  }
  if (user.status === "PENDING") return { error: "Your account is awaiting approval by the project team. You will receive an email when it is approved." };
  if (user.status !== "ACTIVE") return { error: "This account is not active. Contact the project team." };

  await createSession(user, "mfa");
  redirect("/portal/mfa");
}

/** TOTP enrolment data for a user who has not set up 2FA yet. */
export async function mfaSetupData() {
  const s = await readSession();
  if (!s) return null;
  const user = await db.user.findUnique({ where: { id: s.uid } });
  if (!user || user.sessionVersion !== s.sv || user.status !== "ACTIVE") return null;
  if (user.totpEnabled) return { enrolled: true as const };
  let secret = user.totpSecret ? decrypt(user.totpSecret) : null;
  if (!secret) {
    secret = authenticator.generateSecret();
    await db.user.updateMany({where:{id:user.id,totpSecret:null,sessionVersion:s.sv},data:{totpSecret:encrypt(secret)}});
    const stored=await db.user.findUniqueOrThrow({where:{id:user.id}});
    if(!stored.totpSecret || stored.sessionVersion!==s.sv)return null;
    secret=decrypt(stored.totpSecret);
  }
  return { enrolled: false as const, secret, uri: authenticator.keyuri(user.email, "APAC NREN Cyber Readiness", secret) };
}

export async function verifyMfa(_: FormState, form: FormData): Promise<FormState> {
  const s = await readSession();
  if (!s) redirect("/portal/login");
  const user = await db.user.findUnique({ where: { id: s.uid } });
  if (!user?.totpSecret || user.sessionVersion !== s.sv || user.status !== "ACTIVE") redirect("/portal/login");
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await destroySession();
    return { error: "Account locked after repeated failed attempts. Please try again later." };
  }
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code) || !authenticator.check(code, decrypt(user.totpSecret))) {
    await audit(user.id, "user.mfa_failed", user.email);
    if (await registerFailure(user)) {
      await destroySession();
      return { error: "Too many wrong codes. Your account is locked for 15 minutes." };
    }
    return { error: "That code is not valid. Check the time on your phone and try again." };
  }
  const updated = await db.user.update({ where: { id: user.id }, data: { totpEnabled: true, lastLoginAt: new Date(), failedLogins: 0, lockedUntil: null } });
  await createSession(updated, "full");
  await audit(user.id, "user.login", user.email);
  redirect(user.role === "ADMIN" ? "/portal/admin" : "/portal");
}

export async function logout() {
  await destroySession();
  redirect("/portal/login");
}

// ---------------- Password reset ----------------

export async function requestReset(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const user = await db.user.findUnique({ where: { email } });
  const now=Date.now(), remaining=user?.resetExpires ? user.resetExpires.getTime()-now : 0;
  const recent=remaining>RESET_HOURS*3600_000-60_000 && remaining<=RESET_HOURS*3600_000;
  if(user && user.status==="ACTIVE" && !recent){
    const {token,hash}=newToken();
    const claimed=await db.user.updateMany({where:{id:user.id,resetTokenHash:user.resetTokenHash,resetExpires:user.resetExpires},data:{resetTokenHash:hash,resetExpires:new Date(now+RESET_HOURS*3600_000)}});
    if(claimed.count===1){await sendMail(email,emails.passwordReset(token,RESET_HOURS));await audit(user.id,"user.reset_requested",user.email);}
  }
  // Same answer whether or not the account exists (no user enumeration).
  return { ok: "If an active account exists for that email, a reset link has been sent." };
}

export async function resetPassword(_: FormState, form: FormData): Promise<FormState> {
  const token = String(form.get("token") ?? "");
  const pw = passwordSchema.safeParse(form.get("password"));
  if (!pw.success) return { error: pw.error.issues[0].message };
  if (form.get("password") !== form.get("confirm")) return { error: "Passwords do not match." };
  const user = token ? await db.user.findUnique({ where: { resetTokenHash: hashToken(token) } }) : null;
  if (!user || !user.resetExpires || user.resetExpires < new Date()) return { error: "This link is invalid or has expired. Request a new one." };
  const reset = await db.user.updateMany({
    where: { id: user.id, resetTokenHash: hashToken(token), resetExpires: { gt: new Date() } },
    data: {
      passwordHash: await bcrypt.hash(pw.data, BCRYPT_COST),
      resetTokenHash: null,
      resetExpires: null,
      failedLogins: 0,
      lockedUntil: null,
      sessionVersion: { increment: 1 }, // sign out every existing session
    },
  });
  if (reset.count !== 1) return { error: "This link is invalid or has expired. Request a new one." };
  await audit(user.id, "user.password_reset", user.email);
  redirect("/portal/login?reset=1");
}
