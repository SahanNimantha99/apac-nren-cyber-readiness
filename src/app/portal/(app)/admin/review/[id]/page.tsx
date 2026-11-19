import Link from "next/link";
import { notFound } from "next/navigation";
import { Delta } from "@/components/scores";
import { db } from "@/lib/db";
import { DOMAINS, PUBLIC_CHECKS } from "@/lib/framework-data";
import { StatusPill } from "@/components/ui";
import { previousApproved, questionsFor } from "@/lib/portal";
import { computeAll, getScoringSettings } from "@/lib/scoring";
import { ReviewForm } from "@/components/ReviewForm";
import { reviewSubmissionForm } from "../../../../actions/admin";
import { HelpTip } from "@/components/help";

export const metadata = { title: "Review submission" };

export default async function ReviewDetail({ params }: { params: Promise<{ id: string }> }) {
  const sub = await db.submission.findUnique({ where: { id: (await params).id }, include: { nren: true, round: true, answers: true } });
  if (!sub) notFound();
  const [questions, prev, scoring, checks, prevScore] = await Promise.all([
    questionsFor(sub.round.year),
    previousApproved(sub.nrenId, sub.round.year),
    getScoringSettings(),
    db.verificationCheck.findMany({ where: { nrenId: sub.nrenId } }),
    db.scoreRecord.findFirst({ where: { nrenId: sub.nrenId, round: { year: { lt: sub.round.year } } }, orderBy: { round: { year: "desc" } } }),
  ]);
  const est = computeAll(sub.answers, scoring.weights, scoring.aggregation);
  const prevDomains: Record<string, number> | null = prevScore ? JSON.parse(prevScore.domainScores) : null;
  const canAct = sub.status === "SUBMITTED";

  return (
    <div className="space-y-6">
      <Link href="/portal/admin/review" className="text-sm text-muted hover:underline">← Review queue</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="h1">{sub.nren.name}: {sub.round.year} update</h1>
          <p className="text-muted">Submitted {sub.submittedAt?.toLocaleString("en-GB") ?? "—"}</p>
        </div>
        <StatusPill status={sub.status} />
      </div>

      <div className="grid gap-4 md:grid-cols-[auto_1fr]">
        <div className="card">
          <p className="text-sm text-muted">Index if approved as submitted</p>
          <p className="text-4xl font-bold tabular-nums text-brand">{est.overall?.toFixed(1) ?? "n/a"}</p>
          <p className="text-sm">Last approved: {prevScore?.overall.toFixed(1) ?? "—"} <Delta value={prevScore && est.overall !== null ? est.overall - prevScore.overall : null} /></p>
        </div>
        <div className="card overflow-x-auto">
          <table className="table">
            <thead><tr><th>Domain</th><th className="text-right">Last year</th><th className="text-right">Submitted</th><th className="text-right">Change</th></tr></thead>
            <tbody>
              {DOMAINS.map((d) => (
                <tr key={d.key}>
                  <td>{d.name}</td>
                  <td className="text-right tabular-nums">{prevDomains?.[d.key]?.toFixed(1) ?? "—"}</td>
                  <td className="text-right font-semibold tabular-nums">{est.domains[d.key]?.toFixed(1) ?? "—"}</td>
                  <td className="text-right"><Delta value={prevDomains && est.domains[d.key] !== undefined && prevDomains[d.key] !== undefined ? est.domains[d.key] - prevDomains[d.key] : null} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <HelpTip topic="admin-review" />
      <ReviewForm action={reviewSubmissionForm}>
        <input type="hidden" name="submissionId" value={sub.id} />
        <div className="card overflow-x-auto">
          <h2 className="h2">Answers side by side</h2>
          <p className="mt-1 text-sm text-muted">Changed answers are highlighted. Tick “verified” for items you confirmed. Adjust a level if the evidence does not support it.</p>
          <table className="table mt-4 min-w-[960px]">
            <thead>
              <tr><th>Question</th><th className="text-center">Last year</th><th className="text-center">Now</th><th>Evidence</th><th className="text-center">Adjust</th><th className="text-center">Verified</th></tr>
            </thead>
            <tbody>
              {questions.map((q) => {
                const a = sub.answers.find((x) => x.questionCode === q.code);
                const last = prev?.answers.find((x) => x.questionCode === q.code);
                const changed = a && last && a.level !== last.level;
                const check = q.checkKey ? checks.find((c) => c.checkKey === q.checkKey) : null;
                return (
                  <tr key={q.code} className={changed ? (a!.level > last!.level ? "bg-ok-soft/50" : "bg-bad-soft/50") : ""}>
                    <td>
                      <span className="text-xs text-muted">{q.code}</span> {q.text}
                      {q.checkKey && (
                        <span className="mt-1 block text-xs">
                          Public check ({PUBLIC_CHECKS[q.checkKey]?.label}): <strong>{check ? `${check.result}${check.signal ? ` · ${check.signal}` : ""}` : "not recorded"}</strong>{" "}
                          <Link href="/portal/admin/checks" className="text-brand hover:underline">update</Link>
                        </span>
                      )}
                    </td>
                    <td className="text-center">{last?.level ?? "—"}</td>
                    <td className="text-center font-bold">{a?.level ?? "—"}{changed && (a!.level > last!.level ? " ▲" : " ▼")}</td>
                    <td className="max-w-xs text-sm">
                      {a?.evidenceNote}
                      {a?.evidenceLink && <a href={a.evidenceLink} target="_blank" rel="noopener noreferrer" className="block break-all text-brand hover:underline">{a.evidenceLink}</a>}
                      {a?.evidenceFile && <a href={`/portal/evidence/${a.id}`} className="block text-brand hover:underline">📎 {a.evidenceName}</a>}
                      {changed && !a?.evidenceNote && !a?.evidenceLink && !a?.evidenceFile && <span className="text-bad">No evidence</span>}
                    </td>
                    <td className="text-center">
                      {a && (
                        <select name={`adjust_${q.code}`} defaultValue={a.level} className="input w-16 py-1" disabled={!canAct} aria-label={`Adjust level for ${q.code}`}>
                          {[1, 2, 3, 4, 5].map((l) => <option key={l} value={l}>{l}</option>)}
                        </select>
                      )}
                    </td>
                    <td className="text-center">
                      {a && <input type="checkbox" name={`verified_${q.code}`} defaultChecked={a.verified || check?.result === "PASS"} disabled={!canAct} aria-label={`Verified ${q.code}`} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {canAct ? (
          <div className="card space-y-3">
            <label className="label" htmlFor="note">Comments to the NREN (required when returning)</label>
            <textarea id="note" name="note" rows={3} className="input" />
            <div className="flex flex-wrap gap-3">
              <button name="op" value="approve" className="btn-primary">Approve &amp; recalculate score</button>
              <button name="op" value="return" className="btn-danger">Return with comments</button>
            </div>
          </div>
        ) : (
          sub.reviewNote && <p className="card text-sm"><strong>Review note:</strong> {sub.reviewNote}</p>
        )}
      </ReviewForm>
    </div>
  );
}
