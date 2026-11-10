// Safely remove only the 9 imported 2026 survey baseline assessments.
// Run from the project root:
//   node --env-file=.env scripts/remove-2026-survey-import.mjs
//   node --env-file=.env scripts/remove-2026-survey-import.mjs --apply
// Requires Node.js 20.6+, @prisma/client, and DATABASE_URL in .env.
import { Prisma, PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const apply = process.argv.includes('--apply');
const expectedNames = [
  'REANNZ', 'MAFFIN', 'ASTI', 'LEARN', 'PERN',
  'NII', 'ThaiREN', 'BdREN', 'NREN',
].sort();

async function inspect(tx) {
  const scores = await tx.scoreRecord.findMany({
    where: { source: 'BASELINE_2026', round: { year: 2026 } },
    select: {
      id: true, nrenId: true, roundId: true, published: true,
      nren: { select: { name: true } },
      round: { select: { year: true, status: true } },
    },
  });
  const names = scores.map(s => s.nren.name).sort();
  if (JSON.stringify(names) !== JSON.stringify(expectedNames)) {
    throw new Error(`Expected exactly these nine 2026 baseline scores: ${expectedNames.join(', ')}. Found: ${names.join(', ') || '(none)'}. No changes made.`);
  }

  const rows = [];
  for (const score of scores) {
    if (score.published || score.round.status === 'PUBLISHED') {
      throw new Error(`${score.nren.name}: 2026 result is published; no changes made.`);
    }
    const submission = await tx.submission.findUnique({
      where: { nrenId_roundId: { nrenId: score.nrenId, roundId: score.roundId } },
      select: {
        id: true, status: true, submittedBy: true, reviewedBy: true,
        submittedAt: true, reviewedAt: true,
        answers: { select: { id: true, evidenceNote: true } },
      },
    });
    const isImporterSubmission = submission &&
      submission.status === 'APPROVED' &&
      submission.submittedBy === null &&
      submission.reviewedBy === null &&
      submission.submittedAt !== null &&
      submission.reviewedAt !== null &&
      submission.answers.length > 0 &&
      submission.answers.every(a => a.evidenceNote?.startsWith('2026 survey'));
    if (!isImporterSubmission) {
      throw new Error(`${score.nren.name}: submission no longer matches the importer pattern. No changes made.`);
    }
    rows.push({
      nren: score.nren.name, scoreId: score.id,
      submissionId: submission.id, answerCount: submission.answers.length,
    });
  }
  return rows;
}

try {
  if (!apply) {
    const rows = await inspect(db);
    console.table(rows.map(({ nren, answerCount }) => ({ nren, answers: answerCount })));
    console.log(`DRY RUN ONLY: would delete ${rows.length} ScoreRecords, ${rows.length} Submissions, and ${rows.reduce((n, r) => n + r.answerCount, 0)} Answers (cascaded).`);
    console.log('Would keep Nren, Round, Question, User, VerificationCheck, and AuditLog records.');
    console.log('First make a fresh DB backup. Then run again with --apply to execute.');
  } else {
    const rows = await db.$transaction(async tx => {
      const matched = await inspect(tx);
      const scoreIds = matched.map(r => r.scoreId);
      const submissionIds = matched.map(r => r.submissionId);
      const removedScores = await tx.scoreRecord.deleteMany({ where: { id: { in: scoreIds }, source: 'BASELINE_2026' } });
      if (removedScores.count !== matched.length) throw new Error('Score deletion count changed; rolling back.');
      const removedSubmissions = await tx.submission.deleteMany({ where: { id: { in: submissionIds }, status: 'APPROVED' } });
      if (removedSubmissions.count !== matched.length) throw new Error('Submission deletion count changed; rolling back.');
      return matched;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 });
    console.log(`DELETED: ${rows.length} baseline ScoreRecords, ${rows.length} imported Submissions, and ${rows.reduce((n,r)=>n+r.answerCount,0)} related Answers.`);
    console.log('Kept NREN directory, 2026 Round, framework, users, verification checks and audit logs.');
    console.log('NOTE: Nren.staffCount and Nren.institutions previously updated by the importer were NOT reverted.');
  }
} catch (err) {
  console.error('ABORTED:', err.message);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
