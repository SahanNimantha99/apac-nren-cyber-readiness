import type { PrismaClient } from "@prisma/client";
import { DOMAINS, type Option } from "./framework-data";
import { computeAll } from "./scoring-core";
import { DEFAULT_SCORING } from "./scoring";

export type Resolution = { oldLevel: number; oldLabel: string; level: number };
export type Resolutions = Record<string, Resolution>;
const questions = DOMAINS.flatMap((d) => d.questions);

/** A numeric level alone is not enough to migrate an answer: preserve its meaning. */
export function resolveWorkbookAnswer(code: string, oldLevel: number, oldOptions: Option[], resolution?: Resolution) {
  const target = questions.find((q) => q.code === code);
  const oldLabel = oldOptions.find((o) => o.level === oldLevel)?.label;
  if (!target || oldLabel === undefined) return { error: "Original question or selected option is missing." };
  if (resolution) {
    if (resolution.oldLevel !== oldLevel || resolution.oldLabel !== oldLabel) return { error: "Resolution is stale; the original answer has changed." };
    if (!Number.isInteger(resolution.level) || resolution.level < 1 || resolution.level > 5) return { error: "Resolution must select a workbook level from 1 to 5." };
    return { level: resolution.level, oldLabel, reviewed: true };
  }
  const exact = target.options.find((o) => o.label === oldLabel);
  if (!exact) return { error: "The selected wording changed; review against the final workbook options.", oldLabel };
  return { level: exact.level, oldLabel, reviewed: false };
}

/** Dry run by default. All writes, including score recalculation, are one transaction. */
export async function upgradeWorkbook(db: PrismaClient, resolutions: Resolutions = {}, apply = false) {
  return db.$transaction(async (tx) => {
    const [bank, rounds, subs, scores] = await Promise.all([
      tx.question.findMany({ include: { domain: true } }),
      tx.round.findMany(),
      tx.submission.findMany({ include: { answers: true, round: true } }),
      tx.scoreRecord.findMany(),
    ]);
    const conflicts: Record<string, unknown>[] = [];
    for (const q of bank) if (!questions.some((c) => c.code === q.code)) conflicts.push({ questionId: q.id, year: q.year, reason: "Question is outside the final workbook. Review it before upgrading." });
    const changes: { id: string; from: number; to: number; resetVerified: boolean }[] = [];
    const computed = new Map<string, ReturnType<typeof computeAll>>();
    const answerIds = new Set(subs.flatMap((s) => s.answers.map((a) => a.id)));
    for (const id of Object.keys(resolutions)) if (!answerIds.has(id)) conflicts.push({ answerId: id, reason: "Resolution refers to an unknown answer." });
    for (const sub of subs) {
      const answers = [];
      for (const a of sub.answers) {
        const q = bank.find((q) => q.code === a.questionCode && q.year === sub.round.year);
        // The legacy portal could fall back to an earlier year's questions.
        const original = q ?? bank.filter((q) => q.code === a.questionCode && q.year < sub.round.year).sort((a, b) => b.year - a.year)[0];
        const mapped = resolveWorkbookAnswer(a.questionCode, a.level, original ? JSON.parse(original.options) : [], resolutions[a.id]);
        if (mapped.level === undefined) {
          conflicts.push({ answerId: a.id, submissionId: sub.id, nrenId: sub.nrenId, year: sub.round.year, questionCode: a.questionCode, oldLevel: a.level, oldLabel: mapped.oldLabel ?? null, reason: mapped.error, workbookOptions: questions.find((q) => q.code === a.questionCode)?.options });
          continue;
        }
        answers.push({ questionCode: a.questionCode, level: mapped.level });
        if (a.level !== mapped.level || mapped.reviewed) changes.push({ id: a.id, from: a.level, to: mapped.level, resetVerified: true });
      }
      const result = computeAll(answers);
      computed.set(sub.id, result);
      if (sub.status === "APPROVED" && result.overall === null) conflicts.push({ submissionId: sub.id, year: sub.round.year, reason: "Approved submission lacks a scored answer in every domain. Complete/review its answers before upgrading; no score will be invented." });
    }
    for (const score of scores) if (!subs.some((s) => s.nrenId === score.nrenId && s.roundId === score.roundId && s.status === "APPROVED")) conflicts.push({ scoreId: score.id, reason: "Stored score has no approved source submission; reconcile it before recalculation." });
    const years = [...new Set([...bank.map((q) => q.year), ...rounds.map((r) => r.year), 2026, 2027])].sort();
    const report = { method: DEFAULT_SCORING.version, applied: false, years, questionCount: years.length * questions.length, answersRemappedOrReviewed: changes.length, approvedScores: subs.filter((s) => s.status === "APPROVED").length, conflicts };
    if (!apply || conflicts.length) return report;
    for (const [order, d] of DOMAINS.entries()) {
      const domain = await tx.domain.upsert({ where: { key: d.key }, create: { key: d.key, name: d.name, description: d.description, order }, update: { name: d.name, description: d.description, order } });
      for (const year of years) for (const [order, q] of d.questions.entries()) {
        const data = { domainId: domain.id, text: q.text, help: q.help ?? null, checkKey: q.checkKey ?? null, options: JSON.stringify(q.options), order };
        await tx.question.upsert({ where: { code_year: { code: q.code, year } }, create: { ...data, code: q.code, year }, update: data });
      }
    }
    // Do not remove unknown historical questions silently.
    for (const change of changes) await tx.answer.update({ where: { id: change.id }, data: { level: change.to, verified: false } });
    for (const sub of subs.filter((s) => s.status === "APPROVED")) {
      const result = computed.get(sub.id)!;
      const data = { overall: result.overall!, domainScores: JSON.stringify(result.domains), recommendations: JSON.stringify(result.recommendations) };
      await tx.scoreRecord.upsert({ where: { nrenId_roundId: { nrenId: sub.nrenId, roundId: sub.roundId } }, create: { ...data, nrenId: sub.nrenId, roundId: sub.roundId, source: sub.round.isBaseline ? "BASELINE_2026" : "PORTAL", published: false }, update: data });
    }
    await tx.setting.upsert({ where: { key: "scoring" }, create: { key: "scoring", value: JSON.stringify(DEFAULT_SCORING) }, update: { value: JSON.stringify(DEFAULT_SCORING) } });
    await tx.auditLog.create({ data: { action: "workbook.upgraded", target: DEFAULT_SCORING.version, detail: JSON.stringify({ ...report, applied: true, changes }) } });
    return { ...report, applied: true };
  }, { isolationLevel: "Serializable", timeout: 120000 });
}
