import Link from "next/link";
import { redirect } from "next/navigation";
import { BenchmarkBadge } from "@/components/BenchmarkBadge";
import { DomainBars, Delta } from "@/components/scores";
import { db } from "@/lib/db";
import { StatusPill } from "@/components/ui";
import { openRound } from "@/lib/portal";
import { publicIdentity } from "@/lib/public-data";
import { overallLevel } from "@/lib/scoring";
import { requireUser } from "@/lib/session";
import { HelpTip } from "@/components/help";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const user = await requireUser();
  if (user.role === "VIEWER") redirect("/portal/viewer");
  if (user.role === "ADMIN") redirect("/portal/admin");
  if (!user.nren) {
    return <p className="card">Your account is not linked to an NREN yet. Please contact the project team.</p>;
  }
  const nren = user.nren;
  const scores = await db.scoreRecord.findMany({ where: { nrenId: nren.id }, include: { round: true }, orderBy: { round: { year: "desc" } } });
  const [current, prev] = scores;
  const round = await openRound();
  const sub = round ? await db.submission.findUnique({ where: { nrenId_roundId: { nrenId: nren.id, roundId: round.id } } }) : null;
  const status = sub?.status ?? "NOT_STARTED";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="h1">{nren.fullName}</h1>
        <p className="text-muted">
          {nren.country} · Public listing: {nren.consent === "NAMED" ? "by name" : nren.consent === "ANONYMISED" ? `anonymised as “${nren.anonLabel}”` : "not shown"}
        </p>
      </div>

      <HelpTip topic="dashboard" />
      <section className="card border-brand bg-brand-soft">
        {round ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="h2">{round.year} assessment round is open</h2>
              <p className="mt-1 text-sm">
                Status: <StatusPill status={status} />
                {round.deadline && <> · Deadline {round.deadline.toLocaleDateString("en-GB", { dateStyle: "long" })}</>}
              </p>
              {sub?.status === "RETURNED" && sub.reviewNote && (
                <p className="mt-2 rounded bg-paper p-2 text-sm"><strong>Reviewer comments:</strong> {sub.reviewNote}</p>
              )}
            </div>
            <Link href="/portal/assessment" className="btn-primary">
              {status === "NOT_STARTED" ? "Start update" : status === "SUBMITTED" || status === "APPROVED" ? "View submission" : "Continue update"}
            </Link>
          </div>
        ) : (
          <p>No assessment round is open right now. The project team will email you when the next yearly round opens.</p>
        )}
      </section>

      {current ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
          <div className="card space-y-4">
            <div>
              <p className="text-sm font-semibold text-muted">{current.round.year} Readiness Index</p>
              <p className="text-5xl font-bold tabular-nums text-brand">
                {current.overall.toFixed(0)}<span className="text-xl text-muted">/100</span>
              </p>
              <p className="text-sm">Level {overallLevel(current.overall).level}: {overallLevel(current.overall).name}</p>
              <p className="mt-2 text-sm">
                Since {prev?.round.year ?? "last year"}: <Delta value={prev ? current.overall - prev.overall : null} />
              </p>
              <p className="mt-1 text-xs text-muted">{current.published ? "Published on the public site" : "Not yet published"}</p>
            </div>
            {current.published && <BenchmarkBadge name={publicIdentity(nren).displayName} year={current.round.year} index={current.overall} />}
            {current.published && (
              <Link href={`/results/${publicIdentity(nren).publicSlug}`} className="text-sm font-semibold text-brand hover:underline">
                View public scorecard →
              </Link>
            )}
          </div>
          <div className="card">
            <h2 className="h2">Domain scores</h2>
            <div className="mt-4">
              <DomainBars domains={JSON.parse(current.domainScores)} previous={prev ? JSON.parse(prev.domainScores) : undefined} />
            </div>
          </div>
        </div>
      ) : (
        <p className="card">No score yet. Your first score appears after your submission is reviewed.</p>
      )}
    </div>
  );
}
