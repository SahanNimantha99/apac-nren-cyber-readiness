import Link from "next/link";
import { db } from "@/lib/db";
import { DOMAINS } from "@/lib/framework-data";
import { publishedScores, publishedYears, regionalAverage } from "@/lib/public-data";
import { overallLevel } from "@/lib/scoring";

export default async function Home() {
  const years = await publishedYears();
  const latest = years[years.length - 1];
  const scores = latest ? await publishedScores(latest) : [];
  const avg = regionalAverage(scores);
  const news = await db.newsPost.findMany({ where: { published: true }, orderBy: { publishedAt: "desc" }, take: 3 });
  const verified = await db.nren.count({ where: { active: true, checks: { some: {} } } });
  const round = latest ? await db.round.findUnique({ where: { year: latest } }) : null;

  return (
    <>
      <section className="border-b border-line bg-brand-soft">
        <div className="container-page grid gap-10 py-14 md:grid-cols-[1.4fr_1fr] md:items-center">
          <div>
            <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-brand">
              ISIF Asia Fellowship · APNIC Foundation
            </p>
            <h1 className="h1">How cyber-ready are Asia-Pacific research and education networks?</h1>
            <p className="lead mt-4">
              The APAC NREN Cybersecurity Readiness Benchmark measures each National Research and Education Network
              across 7 operational security domains. It combines a survey, public technical checks, document review and
              interviews into one Readiness Index, and NRENs update it every year to track their progress.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              {latest ? (
                <Link href="/results" className="btn-primary">See the {latest} benchmark</Link>
              ) : (
                <Link href="/framework" className="btn-primary">How the benchmark works</Link>
              )}
              <Link href="/self-assessment" className="btn-secondary">Assess your NREN in 15 minutes</Link>
            </div>
          </div>
          {avg && (
            <div className="card shadow-sm">
              <p className="text-sm font-semibold text-muted">{latest} regional average</p>
              <p className="mt-2 text-6xl font-bold tabular-nums text-brand">
                {avg.overall.toFixed(0)}
                <span className="text-2xl font-medium text-muted">/100</span>
              </p>
              <p className="mt-1 text-sm">
                Readiness Index · Level {overallLevel(avg.overall).level} ({overallLevel(avg.overall).name})
              </p>
              {round?.notes && <p className="mt-2 text-xs text-muted">{round.notes}</p>}
              <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-4 text-center text-sm">
                <div>
                  <dt className="text-muted">Benchmarked</dt>
                  <dd className="text-xl font-bold">{scores.length}</dd>
                </div>
                <div>
                  <dt className="text-muted">Verified</dt>
                  <dd className="text-xl font-bold">{verified}</dd>
                </div>
                <div>
                  <dt className="text-muted">Domains</dt>
                  <dd className="text-xl font-bold">{DOMAINS.length}</dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </section>

      <section className="container-page py-12">
        <h2 className="h2">Seven domains of readiness</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DOMAINS.map((d) => (
            <li key={d.key} className="card">
              <p className="font-semibold">{d.name}</p>
              <p className="mt-1 text-sm text-muted">{d.description}</p>
              {avg && (
                <p className="mt-3 text-sm">
                  Regional average <strong className="tabular-nums">{avg.domains[d.key].toFixed(1)}</strong> / 5
                </p>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-4">
          <Link href="/framework" className="font-semibold text-brand hover:underline">How scores are calculated →</Link>
        </p>
      </section>

      <section className="container-page grid gap-6 pb-4 md:grid-cols-2">
        <div className="card">
          <h2 className="h2">For NRENs</h2>
          <p className="mt-2 text-muted">
            Sign in to the portal to update your answers each year, add evidence and see your score improve after
            review. Each NREN receives a Readiness Benchmark badge for its published year.
          </p>
          <div className="mt-4 flex gap-3">
            <Link href="/portal/login" className="btn-primary">Sign in</Link>
            <Link href="/portal/signup" className="btn-secondary">Request access</Link>
            <Link href="/guide" className="btn-secondary">How it works</Link>
          </div>
        </div>
        <div className="card">
          <h2 className="h2">Latest news</h2>
          <ul className="mt-3 space-y-3">
            {news.map((n) => (
              <li key={n.id}>
                <Link href={`/news/${n.slug}`} className="font-medium hover:underline">{n.title}</Link>
                <p className="text-xs text-muted">{n.publishedAt.toLocaleDateString("en-GB", { dateStyle: "medium" })}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
