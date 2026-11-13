import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";

export const SESSION_COOKIE = "nren_session";
const FULL_TTL = 60 * 60 * 8; // 8 hours
const MFA_TTL = 60 * 10; // 10 minutes to complete the second factor

// "mfa": password checked, second factor pending. "full": signed in.
type Stage = "mfa" | "full";
type Payload = { uid: string; stage: Stage; sv: number };
export type Role = "EDITOR" | "APPROVER" | "ADMIN" | "VIEWER";

export function sessionKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars)");
  return new TextEncoder().encode(secret);
}

export async function createSession(user: { id: string; sessionVersion: number }, stage: Stage) {
  const ttl = stage === "full" ? FULL_TTL : MFA_TTL;
  const token = await new SignJWT({ uid: user.id, stage, sv: user.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${ttl}s`)
    .sign(sessionKey());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, // not readable from JavaScript
    secure: process.env.NODE_ENV === "production", // HTTPS only in production
    sameSite: "lax", // not sent on cross-site POSTs
    path: "/",
    maxAge: ttl,
  });
}

export async function readSession(): Promise<Payload | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionKey(), { algorithms: ["HS256"] });
    return { uid: String(payload.uid), stage: payload.stage as Stage, sv: Number(payload.sv ?? -1) };
  } catch {
    return null;
  }
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Ends every existing session of a user (password reset, MFA reset, disable, role change). */
export async function revokeSessions(userId: string) {
  await db.user.update({ where: { id: userId }, data: { sessionVersion: { increment: 1 } } });
}

/** The signed-in, active user, or null. Checked against the database on every request. */
export async function getCurrentUser() {
  const s = await readSession();
  if (!s || s.stage !== "full") return null;
  const user = await db.user.findUnique({ where: { id: s.uid }, include: { nren: true } });
  if (!user || user.status !== "ACTIVE" || user.sessionVersion !== s.sv) return null;
  return user;
}

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** Use in portal pages and server actions. Redirects if not signed in or the role is not allowed. */
export async function requireUser(roles?: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/portal/login");
  if (roles && !roles.includes(user.role as Role)) redirect("/portal");
  return user;
}

/** An NREN editor or approver. Every query must then be scoped to user.nren.id. */
export async function requireNrenUser() {
  const user = await requireUser(["EDITOR", "APPROVER"]);
  if (!user.nren) redirect("/portal");
  return user as CurrentUser & { nren: NonNullable<CurrentUser["nren"]> };
}
