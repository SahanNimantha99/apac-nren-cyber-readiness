import { ActionForm } from "@/components/ActionForm";
import { StatusPill } from "@/components/ui";
import { db } from "@/lib/db";
import { publicIdentity } from "@/lib/public-data";
import { createRound, roundAction, setScorePublished } from "../../../actions/admin";
import { HelpTip } from "@/components/help";

export const metadata = { title: "Rounds & publishing" };

function Op({ roundId, op, label, cls = "btn-secondary", confirm }: { roundId: string; op: string; label: string; cls?: string; confirm?: string }) {
  return (
    <form action={roundAction}>
      <input type="hidden" name="roundId" value={roundId} />
      <input type="hidden" name="op" value={op} />
      <button className={cls} title={confirm}>{label}</button>
    </form>
  );
}

export default async function Rounds() {
  const rounds = await db.round.findMany({
    include: { submissions: true, scores: { include: { nren: true }, orderBy: { overall: "desc" } } },
    orderBy: { year: "desc" },
  });
  const nrenCount = await db.nren.count({ where: { active: true } });

  return (
    <div className="space-y-6">
      <h1 className="h1">Assessment rounds &amp; publishing</h1>
      <HelpTip topic="admin-rounds" />
      <p className="max-w-3xl text-sm text-muted">
        Each year: create the round → check its questions → <strong>open</strong> (emails every NREN) → review submissions
        → <strong>close</strong> → <strong>publish</strong> the year&apos;s benchmark. Once a year is published, later approvals
        in that year appear on the public site straight away.
      </p>

      {rounds.map((r) => {
        const by = (s: string) => r.submissions.filter((x) => x.status === s).length;
        return (
          <section key={r.id} className="card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="h2">
                {r.year} round {r.isBaseline && <span className="pill ml-1 bg-sunken text-muted">baseline</span>}
              </h2>
              <StatusPill status={r.status} kind="round" />
            </div>
            <p className="mt-2 text-sm text-muted">
              {r.submissions.length}/{nrenCount} NRENs started · draft {by("DRAFT")} · submitted {by("SUBMITTED")} · returned {by("RETURNED")} · approved {by("APPROVED")}
              {r.publishedAt && <> · published {r.publishedAt.toLocaleDateString("en-GB")}</>}
            </p>
            <div className="mt-4 flex flex-wrap items-end gap-2">
              {r.status === "DRAFT" && <Op roundId={r.id} op="open" label="Open round & email NRENs" cls="btn-primary" />}
              {r.status === "OPEN" && <Op roundId={r.id} op="remind" label="Send reminders" />}
              {r.status === "OPEN" && <Op roundId={r.id} op="close" label="Close round" />}
              {r.status === "CLOSED" && <Op roundId={r.id} op="reopen" label="Re-open" />}
              {(r.status === "CLOSED" || r.status === "OPEN") && <Op roundId={r.id} op="publish" label={`Publish ${r.year} benchmark`} cls="btn-primary" />}
              {r.status === "PUBLISHED" && <Op roundId={r.id} op="unpublish" label="Unpublish" cls="btn-danger" />}
              {!r.isBaseline && (
                <form action={roundAction} className="flex items-end gap-2">
                  <input type="hidden" name="roundId" value={r.id} />
                  <input type="hidden" name="op" value="deadline" />
                  <div>
                    <label className="label" htmlFor={`dl-${r.id}`}>Deadline</label>
                    <input id={`dl-${r.id}`} type="date" name="deadline" defaultValue={r.deadline?.toISOString().slice(0, 10)} className="input" />
                  </div>
                  <button className="btn-secondary">Set</button>
                </form>
              )}
            </div>

            {r.scores.length > 0 && (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-semibold text-brand">Scores in this round ({r.scores.length}): choose which are public</summary>
                <table className="table mt-3">
                  <thead><tr><th>NREN</th><th>Shown as</th><th className="text-right">Index</th><th>Public</th><th /></tr></thead>
                  <tbody>
                    {r.scores.map((s) => (
                      <tr key={s.id}>
                        <td>{s.nren.name}</td>
                        <td className="text-sm">{s.nren.consent === "HIDDEN" ? <span className="text-bad">not shown (consent)</span> : publicIdentity(s.nren).displayName}</td>
                        <td className="text-right tabular-nums">{s.overall.toFixed(1)}</td>
                        <td>{s.published ? "Yes" : "No"}</td>
                        <td className="text-right">
                          <form action={setScorePublished}>
                            <input type="hidden" name="scoreId" value={s.id} />
                            <input type="hidden" name="published" value={s.published ? "0" : "1"} />
                            <button className="text-sm text-brand hover:underline">{s.published ? "Hide" : "Publish"}</button>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            )}
          </section>
        );
      })}

      <section className="card max-w-md">
        <h2 className="h2">Create a new round</h2>
        <div className="mt-4">
          <ActionForm action={createRound} submitLabel="Create round">
            <div>
              <label className="label" htmlFor="year">Year</label>
              <input id="year" name="year" type="number" min={2026} defaultValue={(rounds[0]?.year ?? 2026) + 1} className="input" />
            </div>
            <div>
              <label className="label" htmlFor="deadline">Deadline</label>
              <input id="deadline" name="deadline" type="date" className="input" />
            </div>
          </ActionForm>
        </div>
      </section>
    </div>
  );
}
