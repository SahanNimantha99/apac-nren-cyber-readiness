import Link from "next/link";
import { db } from "@/lib/db";
import { DOMAINS, ROADMAP } from "@/lib/framework-data";
import { questionsFor } from "@/lib/portal";
import { nextSteps } from "@/lib/scoring";
import { requireNrenUser } from "@/lib/session";

export const metadata = { title: "Recommendations" };

export default async function Recommendations() {
  const user = await requireNrenUser();
  const score = await db.scoreRecord.findFirst({ where: { nrenId: user.nren.id }, include: { round: true }, orderBy: { round: { year: "desc" } } });
  if (!score) return <p className="card">Recommendations appear once your NREN has a reviewed score.</p>;

  const sub = await db.submission.findUnique({
    where: { nrenId_roundId: { nrenId: user.nren.id, roundId: score.roundId } },
    include: { answers: true },
  });
  const questions = await questionsFor(score.round.year);
  const steps = nextSteps(sub?.answers ?? [], questions.map((q) => ({ code: q.code, text: q.text, options: q.opts })));
  const domains: Record<string, number> = JSON.parse(score.domainScores);
  const weakest = DOMAINS.map((d) => ({ ...d, level: domains[d.key] ?? 1 })).sort((a, b) => a.level - b.level);
  const tools = await db.tool.findMany({ where: { published: true } });

  return (
    <div className="max-w-5xl space-y-8">
      <div>
        <h1 className="h1">Recommendations</h1>
        <p className="mt-1 text-muted">
          Based on your {score.round.year} reviewed answers. Each step is the next maturity level for one question, ordered
          by the phased resilience roadmap: start with the quick wins.
        </p>
      </div>

      <section>
        <h2 className="h2">Priority domains</h2>
        <ol className="mt-4 grid gap-4 md:grid-cols-3">
          {weakest.slice(0, 3).map((d, i) => (
            <li key={d.key} className="card border-l-4 border-l-accent">
              <p className="text-xs font-semibold text-accent">Priority {i + 1} · level {d.level.toFixed(1)}</p>
              <p className="font-semibold">{d.name}</p>
              <p className="mt-2 text-sm">{d.tip}</p>
              {tools.filter((t) => t.domainKey === d.key).map((t) => (
                <Link key={t.id} href="/tools" className="mt-2 block text-sm font-semibold text-brand hover:underline">🛠 {t.title}</Link>
              ))}
            </li>
          ))}
        </ol>
      </section>

      {ROADMAP.map((stage) => {
        const items = steps.filter((s) => s.stage.stage === stage.stage);
        if (!items.length) return null;
        return (
          <section key={stage.stage}>
            <h2 className="h2">{stage.stage} <span className="text-base font-normal text-muted">· {stage.when}</span></h2>
            <p className="mt-1 text-sm text-muted">{stage.focus}</p>
            <ul className="mt-3 space-y-3">
              {items.map((s) => (
                <li key={s.code} className="card">
                  <p className="text-xs font-semibold text-brand">{DOMAINS.find((d) => d.key === s.domainKey)?.name} · {s.code}</p>
                  <p className="mt-1 text-sm text-muted">{s.question}</p>
                  <p className="mt-2"><strong>Level {s.current} → {s.next.level}:</strong> {s.next.label}</p>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <p className="text-sm text-muted">
        Ready to record an improvement? Update your answers with evidence in the <Link href="/portal/assessment" className="text-brand hover:underline">annual assessment</Link>.
      </p>
    </div>
  );
}
