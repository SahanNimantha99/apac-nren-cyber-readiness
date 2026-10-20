import { LevelCell } from "@/components/scores";
import { db } from "@/lib/db";
import { DOMAINS } from "@/lib/framework-data";
import { StatusPill } from "@/components/ui";
import { requireNrenUser } from "@/lib/session";
import { PrintButton } from "@/components/PrintButton";

export const metadata = { title: "History" };

export default async function History() {
  const user = await requireNrenUser();
  const subs = await db.submission.findMany({
    where: { nrenId: user.nren.id },
    include: { round: true, answers: { orderBy: { questionCode: "asc" } } },
    orderBy: { round: { year: "desc" } },
  });
  const scores = await db.scoreRecord.findMany({ where: { nrenId: user.nren.id }, include: { round: true } });
  const questions = await db.question.findMany({ orderBy: { year: "desc" } });
  const qText = (code: string, year: number) =>
    questions.find((q) => q.code === code && q.year === year)?.text ?? questions.find((q) => q.code === code)?.text ?? code;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">History</h1>
        <div className="flex gap-2 print:hidden">
          <a href="/portal/history/export" className="btn-secondary">Download spreadsheet (CSV)</a>
          <PrintButton />
        </div>
      </div>

      <section className="card overflow-x-auto">
        <h2 className="h2">Scores by year</h2>
        <table className="table mt-4 min-w-[700px]">
          <thead>
            <tr>
              <th>Year</th>
              <th className="text-right">Index</th>
              {DOMAINS.map((d) => <th key={d.key} className="text-center" title={d.name}>{d.key}</th>)}
              <th>Public</th>
            </tr>
          </thead>
          <tbody>
            {scores.sort((a, b) => b.round.year - a.round.year).map((s) => {
              const dom = JSON.parse(s.domainScores);
              return (
                <tr key={s.id}>
                  <td className="font-semibold">{s.round.year}</td>
                  <td className="text-right font-bold tabular-nums">{s.overall.toFixed(1)}</td>
                  {DOMAINS.map((d) => <LevelCell key={d.key} level={dom[d.key]} />)}
                  <td>{s.published ? "Yes" : "No"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {subs.map((s) => (
        <section key={s.id} className="card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="h2">{s.round.year} answers</h2>
            <StatusPill status={s.status} />
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="table min-w-[600px]">
              <thead>
                <tr>
                  <th>Question</th>
                  <th className="text-center">Level</th>
                  <th>Evidence</th>
                </tr>
              </thead>
              <tbody>
                {s.answers.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <span className="text-xs text-muted">{a.questionCode}</span> {qText(a.questionCode, s.round.year)}
                    </td>
                    <td className="text-center font-semibold">
                      {a.level}
                      {a.verified && <span className="block text-xs text-ok">✓ verified</span>}
                    </td>
                    <td className="text-sm">
                      {a.evidenceNote}
                      {a.evidenceLink && <a href={a.evidenceLink} className="block text-brand hover:underline" rel="noopener noreferrer" target="_blank">{a.evidenceLink}</a>}
                      {a.evidenceFile && <a href={`/portal/evidence/${a.id}`} className="block text-brand hover:underline">📎 {a.evidenceName}</a>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
