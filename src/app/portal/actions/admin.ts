"use server";

import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { assertWorkbookBank } from "@/lib/workbook-bank";
import { randomBytes } from "crypto";
import path from "path";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit } from "@/lib/audit";
import { newToken } from "@/lib/crypto";
import { db } from "@/lib/db";
import { emails } from "@/lib/emails";
import { DOMAINS } from "@/lib/framework-data";
import { sendMail, sendMailToAll } from "@/lib/mail";
import { BCRYPT_COST } from "@/lib/passwords";
import { computeAll, getScoringSettings, DEFAULT_SCORING } from "@/lib/scoring";
import { requireUser, revokeSessions } from "@/lib/session";
import { MAX_UPLOAD_BYTES, putFile } from "@/lib/storage";
import type { FormState } from "./auth";

// Project-admin actions. Every action starts with admin(), which rejects anyone else.

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const ROLES = ["EDITOR", "APPROVER", "ADMIN", "VIEWER"];

async function admin() {
  return requireUser(["ADMIN"]);
}

async function nextAnonLabel() {
  const used = new Set((await db.nren.findMany({ select: { anonLabel: true } })).map((n) => n.anonLabel));
  for (let i = 0; i < 702; i++) {
    const label = "NREN " + (i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26)));
    if (!used.has(label)) return label;
  }
  return `NREN ${Date.now()}`;
}

// ---------------- Users and sign-ups ----------------

export async function approveSignup(form: FormData) {
  const me = await admin();
  const user = await db.user.findUniqueOrThrow({ where: { id: str(form, "userId") } });
  if (user.status !== "PENDING") return;
  const requestedRole = str(form, "role");
  if (!["EDITOR", "APPROVER", "VIEWER"].includes(requestedRole)) throw new Error("Choose a valid requested role.");
  if (requestedRole === "VIEWER") {
    const approved = await db.user.updateMany({ where: { id: user.id, status: "PENDING" }, data: { status: "ACTIVE", role: "VIEWER", nrenId: null } });
    if (approved.count !== 1) return;
    await audit(me.id, "user.approved", user.email, { role: "VIEWER", organization: user.requestedNren });
    await sendMail(user.email, emails.accountApproved(user.name, "the project (read-only Project Viewer access)"));
    revalidatePath("/portal/admin/users");
    return;
  }
  let nrenId = str(form, "nrenId");
  if (nrenId === "NEW") {
    const name = str(form, "newName");
    const country = str(form, "newCountry");
    if (!name || !country) throw new Error("New NREN needs a name and country.");
    const created = await db.nren.create({
      data: { name, fullName: str(form, "newFullName") || name, country, slug: slugify(name), anonLabel: await nextAnonLabel() },
    });
    await audit(me.id, "nren.created", created.name);
    nrenId = created.id;
  }
  const nren = await db.nren.findUniqueOrThrow({ where: { id: nrenId } });
  const role = str(form, "role") === "APPROVER" ? "APPROVER" : "EDITOR";
  await db.user.update({ where: { id: user.id }, data: { status: "ACTIVE", nrenId, role } });
  await audit(me.id, "user.approved", user.email, { role, nren: nren.name });
  await sendMail(user.email, emails.accountApproved(user.name, nren.name));
  revalidatePath("/portal/admin/users");
}

export async function rejectSignup(form: FormData) {
  const me = await admin();
  const user = await db.user.update({ where: { id: str(form, "userId") }, data: { status: "REJECTED" } });
  await audit(me.id, "user.rejected", user.email, str(form, "reason"));
  await sendMail(user.email, emails.accountRejected(user.name, str(form, "reason") || undefined));
  revalidatePath("/portal/admin/users");
}

export async function updateUser(form: FormData) {
  const me = await admin();
  const id = str(form, "userId");
  const op = str(form, "op");
  const user = await db.user.findUniqueOrThrow({ where: { id } });
  if (user.id === me.id && ["disable", "role", "reset-mfa"].includes(op)) return; // admins cannot lock themselves out

  if (op === "disable") {
    await db.user.update({ where: { id }, data: { status: "DISABLED" } });
    await revokeSessions(id);
  }
  if (op === "enable") await db.user.update({ where: { id }, data: { status: "ACTIVE", lockedUntil: null, failedLogins: 0 } });
  if (op === "reset-mfa") {
    await db.user.update({ where: { id }, data: { totpEnabled: false, totpSecret: null } });
    await revokeSessions(id);
  }
  if (op === "reset-password") {
    const { token, hash } = newToken();
    await db.user.update({ where: { id }, data: { resetTokenHash: hash, resetExpires: new Date(Date.now() + 24 * 3600_000) } });
    await sendMail(user.email, emails.passwordReset(token, 24));
  }
  if (op === "role") {
    const role = str(form, "role");
    if (ROLES.includes(role) && role !== user.role) {
      await db.user.update({ where: { id }, data: { role } });
      await revokeSessions(id); // new permissions take effect at the next sign-in
    }
  }
  await audit(me.id, `user.${op}`, user.email, op === "role" ? str(form, "role") : undefined);
  revalidatePath("/portal/admin/users");
}

export async function createUser(_: FormState, form: FormData): Promise<FormState> {
  const me = await admin();
  const email = str(form, "email").toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email." };
  if (await db.user.findUnique({ where: { email } })) return { error: "That email already has an account." };
  const role = ROLES.includes(str(form, "role")) ? str(form, "role") : "EDITOR";
  const nrenId = ["ADMIN", "VIEWER"].includes(role) ? null : str(form, "nrenId") || null;
  if (!["ADMIN", "VIEWER"].includes(role) && !nrenId) return { error: "Choose the user's NREN." };
  const nren = nrenId ? await db.nren.findUnique({ where: { id: nrenId } }) : null;
  const { token, hash } = newToken();
  const name = str(form, "name") || email;
  await db.user.create({
    data: {
      email,
      name,
      role,
      nrenId,
      status: "ACTIVE",
      passwordHash: await bcrypt.hash(randomBytes(24).toString("hex"), BCRYPT_COST), // unusable until they choose one
      resetTokenHash: hash,
      resetExpires: new Date(Date.now() + 7 * 24 * 3600_000),
    },
  });
  await sendMail(email, emails.invitation(name, me.name, nren?.name ?? "the project", role, token));
  await audit(me.id, "user.created", email, { role, nrenId });
  revalidatePath("/portal/admin/users");
  return { ok: `Account created and invitation emailed to ${email}.` };
}

// ---------------- NRENs ----------------

export async function saveNren(_: FormState, form: FormData): Promise<FormState> {
  const me = await admin();
  const id = str(form, "id");
  const data = {
    name: str(form, "name"),
    fullName: str(form, "fullName"),
    country: str(form, "country"),
    website: str(form, "website") || null,
    region: str(form, "region") || null,
    asns: str(form, "asns") || null,
    mainDomain: str(form, "mainDomain") || null,
    csirtName: str(form, "csirtName") || null,
    federation: str(form, "federation") || null,
    consent: ["NAMED", "ANONYMISED", "HIDDEN"].includes(str(form, "consent")) ? str(form, "consent") : "ANONYMISED",
    active: form.get("active") === "on",
  };
  if (!data.name || !data.country) return { error: "Name and country are required." };
  if (id) {
    await db.nren.update({ where: { id }, data: { ...data, anonLabel: str(form, "anonLabel") || undefined } });
  } else {
    await db.nren.create({ data: { ...data, fullName: data.fullName || data.name, slug: slugify(data.name), anonLabel: await nextAnonLabel() } });
  }
  await audit(me.id, id ? "nren.updated" : "nren.created", data.name, data);
  revalidatePath("/portal/admin/nrens");
  return { ok: "Saved." };
}

// ---------------- Rounds and publishing ----------------

export async function createRound(_: FormState, form: FormData): Promise<FormState> {
  const me = await admin();
  const year = Number(str(form, "year"));
  if (!year || year < 2026 || year > 2100) return { error: "Enter a valid year." };
  if (await db.round.findUnique({ where: { year } })) return { error: `A ${year} round already exists.` };
  const deadline = str(form, "deadline");
  await db.round.create({ data: { year, deadline: deadline ? new Date(deadline) : null } });
  await audit(me.id, "round.created", String(year));
  revalidatePath("/portal/admin/rounds");
  return { ok: `${year} round created as a draft. Review its questions, then open it.` };
}

/** New rounds use the final workbook definition. Existing years are upgraded separately. */
async function ensureQuestions(year: number) {
  for (const [i, d] of DOMAINS.entries()) {
    const domain = await db.domain.upsert({ where: { key: d.key }, create: { key: d.key, name: d.name, description: d.description, order: i }, update: { name: d.name, order: i } });
    for (const [order, q] of d.questions.entries()) {
      await db.question.upsert({ where: { code_year: { code: q.code, year } }, update: {}, create: { code: q.code, year, domainId: domain.id, text: q.text, options: JSON.stringify(q.options), help: q.help, checkKey: q.checkKey, order } });
    }
  }
}

/** Emails of active NREN editors/approvers, optionally limited to some NRENs. */
async function nrenContactEmails(nrenIds?: string[]) {
  const users = await db.user.findMany({
    where: { status: "ACTIVE", role: { in: ["EDITOR", "APPROVER"] }, nren: { active: true }, nrenId: nrenIds ? { in: nrenIds } : undefined },
    select: { email: true },
  });
  return users.map((u) => u.email);
}

export async function roundAction(form: FormData) {
  const me = await admin();
  const round = await db.round.findUniqueOrThrow({ where: { id: str(form, "roundId") } });
  const op = str(form, "op");

  if (op === "open") {
    await db.round.updateMany({ where: { status: "OPEN", id: { not: round.id } }, data: { status: "CLOSED" } });
    await ensureQuestions(round.year);
    await db.round.update({ where: { id: round.id }, data: { status: "OPEN", opensAt: new Date() } });
    await sendMailToAll(await nrenContactEmails(), emails.roundOpened(round.year, round.deadline));
  }
  if (op === "close") await db.round.update({ where: { id: round.id }, data: { status: "CLOSED" } });
  if (op === "reopen") await db.$transaction([
    db.round.updateMany({where:{status:"OPEN",id:{not:round.id}},data:{status:"CLOSED"}}),
    db.round.update({where:{id:round.id},data:{status:"OPEN"}}),
  ]);
  if (op === "deadline") {
    const d = str(form, "deadline");
    await db.round.update({ where: { id: round.id }, data: { deadline: d ? new Date(d) : null } });
  }
  if (op === "remind") {
    const done = await db.submission.findMany({ where: { roundId: round.id, status: { in: ["SUBMITTED", "APPROVED"] } }, select: { nrenId: true } });
    const doneIds = new Set(done.map((d) => d.nrenId));
    const nrens = await db.nren.findMany({ where: { active: true } });
    const pending = nrens.filter((n) => !doneIds.has(n.id)).map((n) => n.id);
    await sendMailToAll(await nrenContactEmails(pending), emails.roundReminder(round.year, round.deadline));
  }
  if (op === "publish") {
    await db.round.update({ where: { id: round.id }, data: { status: "PUBLISHED", publishedAt: new Date() } });
    await db.scoreRecord.updateMany({ where: { roundId: round.id }, data: { published: true } });
    await sendMailToAll(await nrenContactEmails(), emails.resultsPublished(round.year));
  }
  if (op === "unpublish") {
    await db.round.update({ where: { id: round.id }, data: { status: "CLOSED", publishedAt: null } });
    await db.scoreRecord.updateMany({ where: { roundId: round.id }, data: { published: false } });
  }
  await audit(me.id, `round.${op}`, String(round.year));
  revalidatePath("/portal/admin/rounds");
}

export async function setScorePublished(form: FormData) {
  const me = await admin();
  const id = str(form, "scoreId");
  const published = str(form, "published") === "1";
  const s = await db.scoreRecord.update({ where: { id }, data: { published }, include: { nren: true, round: true } });
  await audit(me.id, published ? "score.published" : "score.unpublished", `${s.nren.name} ${s.round.year}`);
  revalidatePath("/portal/admin/rounds");
}

// ---------------- Review ----------------

/** Recalculates the score for an approved submission and stores it. */
async function scoreSubmission(submissionId: string, client: Prisma.TransactionClient = db) {
  const sub = await client.submission.findUniqueOrThrow({ where: { id: submissionId }, include: { answers: true, round: true } });
  await assertWorkbookBank(client, sub.round.year);
  if (DOMAINS.flatMap(d=>d.questions).some(q=>!sub.answers.some(a=>a.questionCode===q.code && Number.isInteger(a.level) && a.level>=1 && a.level<=5))) throw new Error("All 19 workbook questions need valid answers before approval.");
  const { weights, aggregation } = await getScoringSettings();
  const s = computeAll(sub.answers, weights, aggregation);
  if (s.overall === null) throw new Error("Every domain needs an answer before a score can be approved.");
  const data = { overall: s.overall, domainScores: JSON.stringify(s.domains), recommendations: JSON.stringify(s.recommendations) };
  return client.scoreRecord.upsert({
    where: { nrenId_roundId: { nrenId: sub.nrenId, roundId: sub.roundId } },
    create: { ...data, nrenId: sub.nrenId, roundId: sub.roundId, published: sub.round.status === "PUBLISHED", source: sub.round.isBaseline ? "BASELINE_2026" : "PORTAL" },
    update: data,
  });
}

/** Keep expected review validation failures in the form; redirects/auth failures still propagate. */
export async function reviewSubmissionForm(_state: FormState, form: FormData): Promise<FormState> {
  try { await reviewSubmission(form); }
  catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (["Choose approve or return.", "Add a comment explaining what needs to change.", "This submission has already been reviewed.", "All 19 workbook questions need valid answers before approval.", "Every domain needs an answer before a score can be approved."].includes(message) || /^Invalid level for [1-7]\.\d\.$/.test(message)) return {error:message};
    throw error;
  }
}

export async function reviewSubmission(form: FormData) {
  const me = await admin();
  const sub = await db.submission.findUniqueOrThrow({ where: { id: str(form, "submissionId") }, include: { nren: true, round: true, answers: true } });
  const op = str(form, "op");
  const note = str(form, "note");
  if (sub.status !== "SUBMITTED") redirect("/portal/admin/review"); // only submissions awaiting review can change

  if (op !== "approve" && op !== "return") throw new Error("Choose approve or return.");
  if (op === "return" && !note) throw new Error("Add a comment explaining what needs to change.");
  const score = await db.$transaction(async (tx) => {
    await assertWorkbookBank(tx, sub.round.year);
    const claimed = await tx.submission.updateMany({ where: { id: sub.id, status: "SUBMITTED" }, data: { status: op === "approve" ? "APPROVED" : "RETURNED", reviewedAt: new Date(), reviewedBy: me.id, reviewNote: note || null } });
    if (claimed.count !== 1) throw new Error("This submission has already been reviewed.");
    for (const a of sub.answers) {
      const raw = form.get(`adjust_${a.questionCode}`);
      const adjusted = raw ? Number(raw) : a.level;
      if (!Number.isInteger(adjusted) || adjusted < 1 || adjusted > 5) throw new Error(`Invalid level for ${a.questionCode}.`);
      const verified = form.get(`verified_${a.questionCode}`) === "on";
      await tx.answer.update({ where: { id: a.id }, data: { level: adjusted, verified } });
      if (adjusted !== a.level) await tx.auditLog.create({ data: { userId: me.id, action: "answer.adjusted", target: `${sub.nren.name} ${sub.round.year} ${a.questionCode}`, detail: JSON.stringify({ from: a.level, to: adjusted }) } });
    }
    const result = op === "approve" ? await scoreSubmission(sub.id, tx) : null;
    await tx.auditLog.create({ data: { userId: me.id, action: op === "approve" ? "assessment.approved" : "assessment.returned", target: `${sub.nren.name} ${sub.round.year}`, detail: JSON.stringify(result ? { overall: result.overall, domains: result.domainScores } : { note }) } });
    return result;
  });
  const contacts = await nrenContactEmails([sub.nrenId]);
  if (score) await sendMailToAll(contacts, emails.submissionApproved(sub.round.year, score.overall, score.published, note));
  else await sendMailToAll(contacts, emails.submissionReturned(sub.round.year, note));
  revalidatePath("/", "layout");
  revalidatePath("/portal/admin/review");
  redirect("/portal/admin/review");
}

// ---------------- Technical verification ----------------

export async function saveCheck(form: FormData) {
  const me = await admin();
  const nrenId = str(form, "nrenId");
  const checkKey = str(form, "checkKey");
  const result = ["PASS", "PARTIAL", "FAIL", "NO_DATA", "NOT_APPLICABLE"].includes(str(form, "result")) ? str(form, "result") : null;
  const signal = str(form, "signal") || null;
  const evidence = str(form, "evidence") || null;
  const nren = await db.nren.findUniqueOrThrow({ where: { id: nrenId } });
  if (!result) {
    await db.verificationCheck.deleteMany({ where: { nrenId, checkKey } });
  } else {
    await db.verificationCheck.upsert({
      where: { nrenId_checkKey: { nrenId, checkKey } },
      create: { nrenId, checkKey, result, signal, evidence, detail: str(form, "detail") || null, checkedBy: me.id },
      update: { result, signal, evidence, detail: str(form, "detail") || null, checkedAt: new Date(), checkedBy: me.id },
    });
    // Mark matching answers in the latest approved submission as verified (or not).
    const latest = await db.submission.findFirst({ where: { nrenId, status: "APPROVED" }, orderBy: { round: { year: "desc" } }, include: { round: true } });
    if (latest) {
      const codes = (await db.question.findMany({ where: { checkKey, year: latest.round.year } })).map((q) => q.code);
      await db.answer.updateMany({ where: { submissionId: latest.id, questionCode: { in: codes } }, data: { verified: result === "PASS" } });
    }
  }
  await audit(me.id, "check.recorded", `${nren.name} ${checkKey}`, { result, signal, detail: str(form, "detail") });
  revalidatePath("/portal/admin/checks");
}

// ---------------- Question bank ----------------

export async function saveQuestion(_: FormState, form: FormData): Promise<FormState> {
  const me = await admin();
  const q = await db.question.findUniqueOrThrow({ where: { id: str(form, "id") } });
  const round = await db.round.findUnique({ where: { year: q.year } });
  if (round && round.status !== "DRAFT" && form.get("force") !== "on") {
    return { error: `The ${q.year} round is ${round.status.toLowerCase()}. Tick “edit anyway” to change a question already in use.` };
  }
  const canonical = DOMAINS.flatMap((d) => d.questions).find((item) => item.code === q.code);
  if (!canonical) return { error: "This question is not in the final workbook." };
  if (q.text !== canonical.text || JSON.stringify(JSON.parse(q.options).map((o: {level: number; label: string}) => ({level: o.level, label: o.label}))) !== JSON.stringify(canonical.options.map((o) => ({level: o.level, label: o.label})))) {
    return { error: "Run the workbook upgrade before editing this question. Existing answers must be checked against the final options." };
  }
  const options = canonical.options;
  await db.question.update({ where: { id: q.id }, data: { help: str(form, "help") || null } });
  await audit(me.id, "question.updated", `${q.code} (${q.year})`, { text: str(form, "text"), options });
  revalidatePath("/portal/admin/questions");
  return { ok: `${q.code} (${q.year}) saved.` };
}

// ---------------- Content ----------------

export async function savePage(_: FormState, form: FormData): Promise<FormState> {
  const me = await admin();
  const key = str(form, "key");
  await db.page.upsert({ where: { key }, create: { key, title: str(form, "title"), body: str(form, "body") }, update: { title: str(form, "title"), body: str(form, "body") } });
  await audit(me.id, "page.updated", key);
  revalidatePath("/", "layout");
  return { ok: "Page saved." };
}

export async function saveNews(_: FormState, form: FormData): Promise<FormState> {
  const me = await admin();
  const id = str(form, "id");
  if (id && await db.newsCandidate.count({ where: { postId: id } })) return { error: "Manage this article in Cybersecurity News." };
  if (form.get("delete") === "on" && id) {
    await db.newsPost.delete({ where: { id } });
    await audit(me.id, "news.deleted", id);
    revalidatePath("/portal/admin/content");
    return { ok: "Post deleted." };
  }
  const title = str(form, "title");
  if (!title) return { error: "Title is required." };
  const data = { title, body: str(form, "body"), author: str(form, "author").slice(0, 120) || "Project team", published: form.get("published") === "on", publishedAt: str(form, "date") ? new Date(str(form, "date")) : new Date() };
  if (id) await db.newsPost.update({ where: { id }, data });
  else await db.newsPost.create({ data: { ...data, slug: `${slugify(title)}-${randomBytes(2).toString("hex")}` } });
  await audit(me.id, id ? "news.updated" : "news.created", title);
  revalidatePath("/portal/admin/content");
  return { ok: "Post saved." };
}

export async function saveTool(_: FormState, form: FormData): Promise<FormState> {
  const me = await admin();
  const id = str(form, "id");
  if (form.get("delete") === "on" && id) {
    await db.tool.delete({ where: { id } });
    await audit(me.id, "tool.deleted", id);
    revalidatePath("/portal/admin/content");
    return { ok: "Tool deleted." };
  }
  let url = str(form, "url");
  const file = form.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_UPLOAD_BYTES) {
      return { error: `Files must be ${MAX_UPLOAD_BYTES / 1024 / 1024} MB or smaller. For larger reports, add a link (e.g. GitHub or Zenodo) instead.` };
    }
    const safe = path.basename(file.name).replace(/[^A-Za-z0-9._-]/g, "_").slice(-100);
    const name = `${randomBytes(3).toString("hex")}-${safe}`;
    await putFile(`files/${name}`, Buffer.from(await file.arrayBuffer()));
    url = `/files/${name}`;
  }
  const title = str(form, "title");
  if (!title) return { error: "Title is required." };
  const domainKey = DOMAINS.some((d) => d.key === str(form, "domainKey")) ? str(form, "domainKey") : null;
  const data = {
    title,
    purpose: str(form, "purpose"),
    domainKey,
    format: str(form, "format"),
    version: str(form, "version"),
    licence: str(form, "licence"),
    releasedAt: str(form, "releasedAt") ? new Date(str(form, "releasedAt")) : new Date(),
    url: url || null,
    category: ["online", "toolkit", "report"].includes(str(form, "category")) ? str(form, "category") : "report",
    sortOrder: Math.min(99, Math.max(0, Math.round(Number(str(form, "sortOrder")) || 0))),
    published: form.get("published") === "on",
  };
  if (id) await db.tool.update({ where: { id }, data });
  else await db.tool.create({ data: { ...data, slug: slugify(title) } });
  await audit(me.id, id ? "tool.updated" : "tool.created", title);
  revalidatePath("/portal/admin/content");
  return { ok: "Tool saved." };
}

// ---------------- Scoring settings ----------------

export async function saveScoring(_: FormState, form: FormData): Promise<FormState> {
  const me = await admin();
  const value = DEFAULT_SCORING;
  await db.setting.upsert({ where: { key: "scoring" }, create: { key: "scoring", value: JSON.stringify(value) }, update: { value: JSON.stringify(value) } });
  await audit(me.id, "scoring.updated", value.version, value);

  if (form.get("recalc") === "on") {
    const subs = await db.submission.findMany({ where: { status: "APPROVED" } });
    await db.$transaction(async (tx) => {
      for (const s of subs) await scoreSubmission(s.id, tx);
    }, { timeout: 120000 });
    revalidatePath("/", "layout");
    await audit(me.id, "scoring.recalculated", `${subs.length} submissions`);
    return { ok: `Recalculated ${subs.length} approved submissions using the final workbook method.` };
  }
  return { ok: "Saved. Existing scores are unchanged until you recalculate." };
}
