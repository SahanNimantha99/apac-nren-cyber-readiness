import Link from "next/link";
import { AssessmentForm, type FormQuestion } from "@/components/AssessmentForm";
import { db } from "@/lib/db";
import { DOMAINS } from "@/lib/framework-data";
import { latestScore, openRound, previousApproved, questionsFor } from "@/lib/portal";
import { StatusPill } from "@/components/ui";
import { getScoringSettings } from "@/lib/scoring";
import { requireNrenUser } from "@/lib/session";
import { HelpTip } from "@/components/help";

export const metadata = { title: "Annual assessment" };

export default async function Assessment() {
  const user = await requireNrenUser();
  const round = await openRound();
  if (!round) {
    return (
      <div className="card max-w-2xl">
        <h1 className="h2">No round is open</h1>
        <p className="mt-2 text-muted">
          The project team opens one assessment round each year and emails every NREN. You can still view your{" "}
          <Link href="/portal/history" className="text-brand hover:underline">past answers</Link>.
        </p>
      </div>
    );
  }

  const [questions, prev, prevScore, sub, scoring] = await Promise.all([
    questionsFor(round.year),
    previousApproved(user.nren.id, round.year),
    latestScore(user.nren.id, round.year),
    db.submission.findUnique({ where: { nrenId_roundId: { nrenId: user.nren.id, roundId: round.id } }, include: { answers: true } }),
    getScoringSettings(),
  ]);
  const status = sub?.status ?? "NOT_STARTED";
  const locked = status === "SUBMITTED" || status === "APPROVED";

  const formQuestions: FormQuestion[] = questions.map((q) => {
    const last = prev?.answers.find((a) => a.questionCode === q.code);
    const cur = sub?.answers.find((a) => a.questionCode === q.code);
    return {
      code: q.code,
      domainKey: q.domain.key,
      text: q.text,
      help: q.help,
      checkKey: q.checkKey,
      options: q.opts,
      lastLevel: last?.level ?? null,
      lastVerified: last?.verified ?? false,
      level: cur?.level ?? last?.level ?? null,
      note: cur?.evidenceNote ?? "",
      link: cur?.evidenceLink ?? "",
      fileName: cur?.evidenceName ?? null,
      answerId: cur?.id ?? null,
    };
  });

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="h1">{round.year} annual assessment</h1>
          <p className="mt-1 text-muted">
            Last year&apos;s answers{prev ? ` (${prev.round.year})` : ""} are already filled in. Change only what has improved
            or changed, and add evidence for each improvement.
          </p>
        </div>
        <StatusPill status={status} />
      </div>
      {sub?.status === "RETURNED" && sub.reviewNote && (
        <div className="card mt-4 border-bad/40 bg-[#fde2e1]">
          <strong>Returned by the project team:</strong> {sub.reviewNote}
        </div>
      )}
      <div className="mt-4">
        <HelpTip topic="assessment" open={status === "NOT_STARTED"} />
      </div>
      <AssessmentForm
        questions={formQuestions}
        domains={DOMAINS.map((d) => ({ key: d.key, name: d.name }))}
        weights={scoring.weights}
        aggregation={scoring.aggregation}
        lastDomains={prevScore ? JSON.parse(prevScore.domainScores) : null}
        lastOverall={prevScore?.overall ?? null}
        lastYear={prevScore?.round.year ?? null}
        locked={locked}
        isApprover={user.role === "APPROVER"}
      />
    </div>
  );
}
