import { PublicPageHeader } from "@/components/PublicPageHeader";
import Link from "next/link";
import { db } from "@/lib/db";
import { LevelCell } from "@/components/scores";
import { DOMAINS } from "@/lib/framework-data";
import { publishedScores, publishedYears, regionalAverage } from "@/lib/public-data";
import { overallLevel } from "@/lib/scoring";

export const metadata = { title: "Benchmark results" };

export default async function Results({ searchParams }: { searchParams: Promise<{ year?: string; country?: string }> }) {
  const sp = await searchParams;
  const years = await publishedYears();
  const year = Number(sp.year) || years[years.length - 1];

  if (!year) {
    return (
      <PublicPageHeader image="banner-padlock-net" eyebrow="Readiness Benchmark" title="Benchmark results" intro="Results will be published here once the project team releases them." />
    );
  }

  const all = await publishedScores(year);
  const prevAll = years.includes(year - 1) ? await publishedScores(year - 1) : [];
  const countries = [...new Set(all.map((s) => s.country).filter(Boolean))].sort() as string[];
  const scores = sp.country ? all.filter((s) => s.country === sp.country) : all;
  const avg = regionalAverage(all);
  const round = await db.round.findUnique({ where: { year } });

  return (
    <>
    <PublicPageHeader
        image="banner-padlock-net"
      eyebrow="Readiness Benchmark"
      title={`${year} Benchmark results`}
      intro={<>{all.length} NRENs · Regional average Readiness Index <strong className="text-ink">{avg?.overall.toFixed(0)}</strong>/100</>}
    >
        <form className="flex flex-wrap items-end gap-2" method="get">
          <div>
            <label htmlFor="year" className="label">Year</label>
            <select id="year" name="year" defaultValue={year} className="input">
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="country" className="label">Country</label>
            <select id="country" name="country" defaultValue={sp.country ?? ""} className="input">
              <option value="">All countries</option>
              {countries.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <button className="btn-secondary">Apply</button>
        </form>
    </PublicPageHeader>
    <div className="container-page py-10">

      {round?.notes && <p className="card bg-sunken text-sm">{round.notes}</p>}
      <div className="mt-4 flex flex-wrap gap-3 text-sm">
        <Link href="/results/trends" className="font-semibold text-brand hover:underline">Year-on-year trends →</Link>
        <span className="text-muted">Anonymised NRENs are shown as “NREN A”, “NREN B”… and have no country listed.</span>
      </div>

      <h2 className="h2 mt-8">Domain heat map</h2>
      <p className="mt-1 text-sm text-muted">Maturity level 1 (initial) to 5 (optimised) for each domain.</p>
      <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-paper shadow-card">
        <table className="table min-w-[860px]">
          <thead>
            <tr>
              <th scope="col">NREN</th>
              <th scope="col" className="text-right">Index</th>
              <th scope="col" className="text-right">Change</th>
              {DOMAINS.map((d) => (
                <th key={d.key} scope="col" className="text-center" title={d.name}>
                  <abbr title={d.name} className="no-underline">{d.short}</abbr>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {scores.map((s) => {
              const prev = prevAll.find((p) => p.nrenId === s.nrenId);
              const delta = prev ? s.overall - prev.overall : null;
              return (
                <tr key={s.nrenId}>
                  <th scope="row" className="bg-paper font-medium">
                    <Link href={`/results/${s.publicSlug}?year=${year}`} className="text-brand hover:underline">
                      {s.displayName}
                    </Link>
                    {s.country && <span className="block text-xs font-normal text-muted">{s.country}</span>}
                  </th>
                  <td className="text-right font-bold tabular-nums">
                    {s.overall.toFixed(0)}
                    <span className="block text-xs font-normal text-muted">L{overallLevel(s.overall).level}</span>
                  </td>
                  <td className="text-right tabular-nums">
                    {delta === null ? <span className="text-muted">–</span> : (
                      <span className={delta > 0 ? "text-ok" : delta < 0 ? "text-bad" : "text-muted"}>
                        {delta > 0 ? "+" : ""}{delta.toFixed(1)}
                      </span>
                    )}
                  </td>
                  {DOMAINS.map((d) => (
                    <LevelCell key={d.key} level={s.domains[d.key]} />
                  ))}
                </tr>
              );
            })}
            {avg && !sp.country && (
              <tr className="border-t-2 border-line-strong">
                <th scope="row" className="bg-sunken">Regional average</th>
                <td className="bg-sunken text-right font-bold tabular-nums">{avg.overall.toFixed(0)}</td>
                <td className="bg-sunken" />
                {DOMAINS.map((d) => (
                  <LevelCell key={d.key} level={avg.domains[d.key]} />
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
    </>
  );
}
