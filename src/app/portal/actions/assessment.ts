"use server";

import { revalidatePath } from "next/cache";
import { assertWorkbookBank } from "@/lib/workbook-bank";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { emails } from "@/lib/emails";
import { sendMailToAll } from "@/lib/mail";
import { openRound, previousApproved, questionsFor, saveEvidence } from "@/lib/portal";
import { requireNrenUser } from "@/lib/session";
import type { FormState } from "./auth";

export async function saveAssessment(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireNrenUser();
  const intent = String(form.get("intent") ?? "draft"); // draft | ready | submit
  if (!["draft", "ready", "submit"].includes(intent)) return { error: "Invalid assessment action." };
  const round = await openRound();
  if (!round) return { error: "No assessment round is open." };

  const existing = await db.submission.findUnique({
    where: { nrenId_roundId: { nrenId: user.nren.id, roundId: round.id } },
    include: { answers: true },
  });
  if (existing && (existing.status === "SUBMITTED" || existing.status === "APPROVED")) {
    return { error: "This submission is locked while it is under review or after approval." };
  }
  if (intent === "submit" && user.role !== "APPROVER") {
    return { error: "Only your NREN's approver can submit to the project team." };
  }

  try { await assertWorkbookBank(db, round.year); } catch (error) { return { error: (error as Error).message }; }
  const questions = await questionsFor(round.year);
  const prev = await previousApproved(user.nren.id, round.year);
  const prevLevel = (code: string) => prev?.answers.find((a) => a.questionCode === code)?.level ?? 0;

  // Gather and validate first, then write.
  const rows: { code: string; level: number; note: string | null; link: string | null; file: File | null }[] = [];
  const missingEvidence: string[] = [];
  for (const q of questions) {
    const level = Number(form.get(`level_${q.code}`));
    if (!level) continue;
    if (!Number.isInteger(level) || level < 1 || level > 5) return { error: `Invalid answer for ${q.code}.` };
    const note = String(form.get(`note_${q.code}`) ?? "").trim().slice(0, 2000) || null;
    const link = String(form.get(`link_${q.code}`) ?? "").trim() || null;
    if (link && !/^https?:\/\//i.test(link)) return { error: `Evidence link for ${q.code} must start with http:// or https://` };
    const f = form.get(`file_${q.code}`);
    const file = f instanceof File && f.size > 0 ? f : null;
    const had = existing?.answers.find((a) => a.questionCode === q.code);
    if (level > prevLevel(q.code) && prev && !note && !link && !file && !had?.evidenceNote && !had?.evidenceLink && !had?.evidenceFile) {
      missingEvidence.push(q.code);
    }
    rows.push({ code: q.code, level, note, link, file });
  }

  if (intent !== "draft") {
    if (rows.length < questions.length) return { error: `Please answer all ${questions.length} questions before submitting (${rows.length} answered).` };
    if (missingEvidence.length) return { error: `Add evidence for each improvement before submitting: ${missingEvidence.join(", ")}.` };
  }

  const changes: Record<string, [number | null, number]> = {};
  const prepared: Array<(typeof rows)[number] & { stored: { stored: string; original: string } | null; had: NonNullable<typeof existing>["answers"][number] | undefined }> = [];
  for (const r of rows) {
    const had = existing?.answers.find(a => a.questionCode === r.code);
    let stored: {stored:string;original:string} | null = null;
    if (r.file) { try { stored = await saveEvidence(user.nren.id,r.file); } catch(e) { return {error:`${r.code}: ${(e as Error).message}`}; } }
    if (had?.level !== r.level) changes[r.code] = [had?.level ?? null,r.level];
    prepared.push({...r,stored,had});
  }
  let sub;
  try {
    sub = await db.$transaction(async tx => {
      const data = {status:intent === "submit" ? "SUBMITTED" : "DRAFT", ...(intent === "submit" ? {submittedAt:new Date(),submittedBy:user.id} : {})};
      let saved;
      if (existing) {
        const claimed = await tx.submission.updateMany({where:{id:existing.id,updatedAt:existing.updatedAt,status:{in:["DRAFT","RETURNED","NOT_STARTED"]}},data});
        if(claimed.count !== 1) throw new Error("Assessment changed in another session");
        saved=existing;
      } else saved=await tx.submission.create({data:{nrenId:user.nren.id,roundId:round.id,...data}});
      for(const r of prepared) await tx.answer.upsert({
        where:{submissionId_questionCode:{submissionId:saved.id,questionCode:r.code}},
        create:{submissionId:saved.id,questionCode:r.code,level:r.level,evidenceNote:r.note,evidenceLink:r.link,evidenceFile:r.stored?.stored,evidenceName:r.stored?.original},
        update:{level:r.level,evidenceNote:r.note,evidenceLink:r.link,...(r.stored?{evidenceFile:r.stored.stored,evidenceName:r.stored.original}:{}),...(r.had && r.had.level!==r.level?{verified:false}:{})},
      });
      await tx.answer.deleteMany({where:{submissionId:saved.id,questionCode:{notIn:rows.map(r=>r.code)}}});
      return saved;
    });
  } catch { return {error:"The assessment could not be saved, or changed in another session. Reload and try again."}; }

  if (intent === "submit") {
    await audit(user.id, "assessment.submitted", `${user.nren.name} ${round.year}`, changes);
    const admins = await db.user.findMany({ where: { role: "ADMIN", status: "ACTIVE" }, select: { email: true } });
    await sendMailToAll(admins.map((a) => a.email), emails.submittedForAdmin(user.nren.name, round.year, sub.id));
    revalidatePath("/portal", "layout");
    revalidatePath("/portal/admin/review");
    revalidatePath("/portal/admin");
    return { ok: "Submitted. The project team will review your update and email you." };
  }

  await audit(user.id, "assessment.saved", `${user.nren.name} ${round.year}`, changes);

  if (intent === "ready") {
    const approvers = await db.user.findMany({ where: { nrenId: user.nren.id, role: "APPROVER", status: "ACTIVE" }, select: { email: true } });
    await sendMailToAll(approvers.map((a) => a.email), emails.readyForApprover(user.name, round.year));
    revalidatePath("/portal/assessment");
    return { ok: `Saved. Your approver${approvers.length === 1 ? " has" : "s have"} been asked to review and submit.` };
  }

  revalidatePath("/portal/assessment");
  return { ok: "Draft saved. You can come back and finish later." };
}
