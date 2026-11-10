import Link from "next/link";
import { notFound } from "next/navigation";
import { BenchmarkBadge } from "@/components/BenchmarkBadge";
import { DomainBars, Delta, TrendChart } from "@/components/scores";
import { db } from "@/lib/db";
import { DOMAINS, PUBLIC_CHECKS } from "@/lib/framework-data";
import { findPublicNren, publicIdentity, publishedYears, publicParticipation } from "@/lib/public-data";
import { overallLevel } from "@/lib/scoring";

type Params = { params: Promise<{ slug: string }>; searchParams: Promise<{ year?: string }> };

export async function generateMetadata({ params }: Params) {
  const nren = await findPublicNren((await params).slug);
  return { title: nren ? `${publicIdentity(nren).displayName} scorecard` : "Scorecard" };
}

export default async function Scorecard({ params, searchParams }: Params) {
  const { slug } = await params;
  const sp = await searchParams;
  const nren = await findPublicNren(slug);
  if (!nren) notFound();
  const id = publicIdentity(nren);

  const records = await db.scoreRecord.findMany({
    where: { nrenId: nren.id, published: true },
    include: { round: true },
    orderBy: { round: { year: "asc" } },
  });
  const years = await publishedYears();
  const year = Number(sp.year) || years[years.length - 1];
  if (!years.includes(year)) notFound();
  const idx = records.findIndex((r) => r.round.year === year);
  if (idx < 0) {
    const participation = (await publicParticipation(year)).find(n => n.nrenId === nren.id);
    return <div className="container-page py-12">
      <Link href={`/results?year=${year}`} className="text-brand hover:underline">Benchmark results</Link>
      <h1 className="h1 mt-3">{id.displayName}</h1>
      <p className="card mt-6 text-muted">{participation?.message ?? "Results not published"}</p>
    </div>;
  }
  const current = records[idx];
  const prev = idx > 0 ? records[idx - 1] : null;
  const domains: Record<string, number> = JSON.parse(current.domainScores);
  const prevDomains: Record<string, number> | undefined = prev ? JSON.parse(prev.domainScores) : undefined;
  const level = overallLevel(current.overall);

  const checks = await db.verificationCheck.findMany({ where: { nrenId: nren.id } });
  const weakest = Object.entries(domains).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([k]) => DOMAINS.find((d) => d.key === k)!);
  const tools = await db.tool.findMany({ where: { published: true, domainKey: { in: weakest.map((w) => w.key) } } });
  const siteUrl = process.env.SITE_URL ?? "";
  const badgePath = `/badge/${id.publicSlug}/${current.round.year}`;

  return (
    <div className="container-page py-12">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/results" className="hover:underline">Results</Link> / {id.displayName}
      </nav>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-6">
        <div>
          <h1 className="h1">{id.displayName}</h1>
          <p className="lead mt-1">{id.named ? `${id.fullName} · ${id.country}` : "This NREN takes part anonymously."}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {records.map((r) => (
              <Link
                key={r.id}
                href={`/results/${id.publicSlug}?year=${r.round.year}`}
                className={`pill ${r.round.year === current.round.year ? "bg-brand text-brand-ink" : "bg-sunken text-ink"}`}
              >
                {r.round.year}
              </Link>
            ))}
          </div>
        </div>
        <BenchmarkBadge name={id.displayName} year={current.round.year} index={current.overall} />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_2fr]">
        <div className="card">
          <p className="text-sm font-semibold text-muted">{current.round.year} Readiness Index</p>
          <p className="mt-1 text-6xl font-bold tabular-nums text-brand">
            {current.overall.toFixed(0)}
            <span className="text-2xl font-medium text-muted">/100</span>
          </p>
          <p className="mt-1">Level {level.level}: {level.name}</p>
          <p className="mt-3 text-sm">
            Change since {prev ? prev.round.year : "last year"}: <Delta value={prev ? current.overall - prev.overall : null} />
          </p>
          <p className="mt-1 text-xs text-muted">
            Source: {current.source === "BASELINE_2026" ? "2026 survey; free-text answers coded against the workbook criteria" : "Annual portal update, reviewed by the project team"}
          </p>
        </div>
        <div className="card">
          <h2 className="h2">Domain scores</h2>
          {prevDomains && <p className="text-xs text-muted">Marker shows {prev!.round.year} level.</p>}
          <div className="mt-4">
            <DomainBars domains={domains} previous={prevDomains} />
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="card">
          <h2 className="h2">Top 3 recommended improvements</h2>
          <ol className="mt-3 list-decimal space-y-3 pl-5">
            {weakest.map((d) => (
              <li key={d.key}>
                <strong>{d.name}</strong> ({domains[d.key].toFixed(1)}/5): {d.tip}
                {tools.filter((t) => t.domainKey === d.key).map((t) => (
                  <Link key={t.id} href="/tools" className="ml-1 text-sm font-semibold text-brand hover:underline">
                    Tool: {t.title} →
                  </Link>
                ))}
              </li>
            ))}
          </ol>
        </div>
        <div className="card">
          <h2 className="h2">Public technical checks</h2>
          <p className="mt-1 text-sm text-muted">
            Passive checks of public registries by the project team. Other results are self-reported.
          </p>
          {!id.named ? (
            // Per-check results can be matched against public registries and would
            // identify an anonymised NREN, so only the count is shown.
            <div className="mt-4">
              <p className="text-4xl font-bold tabular-nums text-brand">
                {checks.filter((c) => c.result === "PASS").length}
                <span className="text-lg font-medium text-muted"> of {Object.keys(PUBLIC_CHECKS).length} verified</span>
              </p>
              <p className="mt-2 text-sm text-muted">
                Individual check results are not shown for NRENs that take part anonymously, because they could reveal
                the NREN&apos;s identity. See the <Link href="/framework" className="text-brand hover:underline">list of checks</Link>.
              </p>
            </div>
          ) : (
          <ul className="mt-3 space-y-3 text-sm">
            {Object.entries(PUBLIC_CHECKS).map(([key, meta]) => {
              const c = checks.find((x) => x.checkKey === key);
              return (
                <li key={key}>
                  <div className="flex items-center justify-between gap-3">
                    <span>{meta.label}</span>
                    {c?.result === "PASS" ? (
                      <span className="pill shrink-0 bg-ok-soft text-ok">✓ Verified</span>
                    ) : c?.result === "PARTIAL" ? (
                      <span className="pill shrink-0 bg-warn-soft text-warn">◐ Partial</span>
                    ) : c?.result === "FAIL" ? (
                      <span className="pill shrink-0 bg-bad-soft text-bad">✗ Not met</span>
                    ) : c?.result === "NO_DATA" ? (
                      <span className="pill shrink-0 bg-sunken text-muted">No public data</span>
                    ) : (
                      <span className="pill shrink-0 bg-sunken text-muted">Not checked</span>
                    )}
                  </div>
                  {c && (
                    <p className="mt-0.5 text-xs text-muted">
                      {c.signal && <>{c.signal} · </>}checked {c.checkedAt.toLocaleDateString("en-GB", { dateStyle: "medium" })}
                      {c.detail && <span className="mt-0.5 block">{c.detail}</span>}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          )}
        </div>
      </div>

      {records.length > 1 && (
        <div className="card mt-6">
          <h2 className="h2">Trend</h2>
          <TrendChart
            years={records.map((r) => r.round.year)}
            series={[{ name: id.displayName, emphasis: true, values: Object.fromEntries(records.map((r) => [r.round.year, r.overall])) }]}
          />
        </div>
      )}

      <div className="card mt-6 bg-sunken">
        <h2 className="font-semibold">Show this benchmark on your website</h2>
        <p className="mt-1 text-sm text-muted">Copy this HTML to embed your {current.round.year} Readiness Benchmark badge.</p>
        <pre className="mt-3 overflow-x-auto rounded bg-paper p-3 text-xs">
{`<a href="${siteUrl}/results/${id.publicSlug}"><img src="${siteUrl}${badgePath}" alt="${id.displayName} – APAC NREN Cyber Readiness Benchmark ${current.round.year}: ${current.overall.toFixed(0)}/100" width="300" height="96"></a>`}
        </pre>
      </div>
    </div>
  );
}
