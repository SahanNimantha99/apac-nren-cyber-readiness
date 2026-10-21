import { PublicPageHeader } from "@/components/PublicPageHeader";
import Link from "next/link";
import { TrendChart } from "@/components/scores";
import { publishedScores, publishedYears } from "@/lib/public-data";

export const metadata = { title: "Trends" };

export default async function Trends() {
  const years = await publishedYears();
  const scores = await publishedScores();

  const byNren = new Map<string, { name: string; slug: string; values: Record<number, number> }>();
  const regional: Record<number, number> = {};
  for (const y of years) {
    const ys = scores.filter((s) => s.year === y);
    if (ys.length) regional[y] = ys.reduce((a, s) => a + s.overall, 0) / ys.length;
  }
  for (const s of scores) {
    const e = byNren.get(s.nrenId) ?? { name: s.displayName, slug: s.publicSlug, values: {} };
    e.values[s.year] = s.overall;
    byNren.set(s.nrenId, e);
  }
  const rows = [...byNren.values()];

  return (
    <>
    <PublicPageHeader image="banner-padlock-net" eyebrow="Readiness Benchmark" title="Year-on-year trends" intro="Readiness Index (0–100) for each NREN and the regional average." />
    <div className="container-page py-10">
      {years.length < 2 && (
        <p className="card bg-sunken text-sm">
          Only the {years[0] ?? "first"} baseline is published so far. Trends appear after the first annual update round.
        </p>
      )}
      <div className="card mt-6">
        <TrendChart years={years} series={[...rows.map((r) => ({ name: r.name, values: r.values })), { name: "Region", values: regional, emphasis: true }]} />
      </div>

      <div className="mt-8 overflow-x-auto rounded-xl border border-line bg-paper shadow-card">
        <table className="table">
          <thead>
            <tr>
              <th>NREN</th>
              {years.map((y) => (
                <th key={y} className="text-right">{y}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.slug}>
                <td>
                  <Link href={`/results/${r.slug}`} className="text-brand hover:underline">{r.name}</Link>
                </td>
                {years.map((y) => (
                  <td key={y} className="text-right tabular-nums">{r.values[y]?.toFixed(1) ?? "–"}</td>
                ))}
              </tr>
            ))}
            <tr className="font-bold">
              <td>Regional average</td>
              {years.map((y) => (
                <td key={y} className="text-right tabular-nums">{regional[y]?.toFixed(1) ?? "–"}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    </>
  );
}
