import { PublicPageHeader } from "@/components/PublicPageHeader";
import Link from "next/link";
import { DOMAINS, MATURITY_LEVELS, PUBLIC_CHECKS, ROADMAP } from "@/lib/framework-data";
import { getScoringSettings } from "@/lib/scoring";

export const metadata = { title: "Framework and method" };

const STREAMS = [
  { name: "Structured survey", text: "19 scored questions across the 7 domains, answered by up to three people per NREN (Director/CEO, Technical Lead, NOC/CSIRT Lead)." },
  { name: "Technical verification", text: "Passive checks of public registries (RPKI, ROV, DNSSEC, FIRST, APCERT, Trusted Introducer, eduGAIN) that cannot be self-reported away." },
  { name: "Document review", text: "Policies, plans and logs shared by NRENs are checked against the survey claim they support." },
  { name: "Interviews", text: "Semi-structured interviews with NREN leaders and staff explain the numbers and test surprising results." },
];

export default async function Framework() {
  const scoring = await getScoringSettings();
  const totalW = Object.values(scoring.weights).reduce((s, w) => s + w, 0);

  return (
    <>
    <PublicPageHeader
      eyebrow="Method"
      title="Framework and method"
      intro="Every NREN is assessed in 7 operational security domains. Each domain gets a maturity level from 1 to 5, and the levels are combined into a Readiness Index from 0 to 100. The framework is rooted in the GÉANT Security Baseline and ENISA models, adapted for lower-resourced Asia-Pacific NRENs and validated with the community at APAN62."
    >
      <Link href="/self-assessment" className="btn-primary">Try the free self-assessment</Link>
    </PublicPageHeader>
    <div className="container-page py-10">
      <h2 className="h2">Maturity levels</h2>
      <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {MATURITY_LEVELS.map((m) => (
          <li key={m.level} className="card">
            <p className="text-2xl font-bold text-brand">{m.level}</p>
            <p className="font-semibold">{m.name}</p>
            <p className="mt-1 text-sm text-muted">{m.text}</p>
          </li>
        ))}
      </ol>

      <h2 className="h2 mt-12">The 7 domains</h2>
      <div className="mt-4 space-y-4">
        {DOMAINS.map((d, i) => (
          <details key={d.key} className="card" open={i === 0}>
            <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2">
              <span className="text-lg font-semibold">{i + 1}. {d.name}</span>
              <span className="text-sm text-muted">
                {d.questions.length} questions · weight {(((scoring.weights[d.key] ?? 1) / totalW) * 100).toFixed(0)}%
              </span>
            </summary>
            <p className="mt-2">{d.description}</p>
            <p className="mt-1 text-sm text-muted">Reference standards: {d.standards}</p>
            <div className="mt-4 overflow-x-auto">
              <table className="table min-w-[600px]">
                <thead>
                  <tr><th className="w-36">Level</th><th>What it looks like</th></tr>
                </thead>
                <tbody>
                  {d.levels.map((text, l) => (
                    <tr key={l}>
                      <td className="font-semibold">{l + 1} · {MATURITY_LEVELS[l].name}</td>
                      <td>{text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        ))}
      </div>

      <h2 className="h2 mt-12">Four evidence streams</h2>
      <p className="mt-2 max-w-3xl text-muted">
        Self-reported answers alone tend to overstate security. The benchmark triangulates four sources (explanatory
        sequential mixed methods).
      </p>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2">
        {STREAMS.map((s) => (
          <li key={s.name} className="card">
            <p className="font-semibold">{s.name}</p>
            <p className="mt-1 text-sm text-muted">{s.text}</p>
          </li>
        ))}
      </ul>

      <h2 className="h2 mt-12">How the Readiness Index is calculated</h2>
      <ol className="mt-4 max-w-3xl list-decimal space-y-3 pl-5">
        <li>Each answer is a statement that maps to a maturity level from 1 to 5.</li>
        <li><strong>Domain level</strong> = the average of that domain&apos;s answered questions. A blank or “don&apos;t know” is left out, not counted as Level 1.</li>
        <li>
          <strong>Readiness Index</strong> = the {scoring.aggregation === "geometric" ? "weighted geometric mean" : "weighted arithmetic mean"} of
          the 7 domain levels, rescaled so that level 1 is 0 and level 5 is 100 (OECD/JRC composite-indicator method).
          {scoring.aggregation === "geometric" && " The geometric mean means a very weak domain, such as having no incident response, cannot be hidden by strong results elsewhere."}
        </li>
        <li>Answers that public data can check are marked <strong>verified</strong> once the project team confirms them. Verified and self-reported results are shown differently on scorecards.</li>
        <li>NRENs update their answers in the portal every year, with evidence. Scores change only after the project team reviews the update, and can go down too, for example when a certification lapses.</li>
      </ol>

      <h2 className="h2 mt-12">Public technical checks</h2>
      <div className="mt-4 overflow-x-auto">
        <table className="table min-w-[600px]">
          <thead><tr><th>Check</th><th>Domain</th><th>Public source</th></tr></thead>
          <tbody>
            {Object.entries(PUBLIC_CHECKS).map(([k, c]) => (
              <tr key={k}>
                <td>{c.label}</td>
                <td>{DOMAINS.find((d) => d.key === c.domain)?.name}</td>
                <td className="text-muted">{c.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-sm text-muted">All checks are passive look-ups of public registries; no NREN system is ever scanned.</p>

      <h2 className="h2 mt-12">Phased resilience roadmap</h2>
      <ol className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ROADMAP.map((r, i) => (
          <li key={r.stage} className="card">
            <p className="text-sm font-semibold text-brand">Stage {i + 1} · {r.when}</p>
            <p className="font-semibold">{r.stage}</p>
            <p className="mt-1 text-sm text-muted">{r.focus}</p>
          </li>
        ))}
      </ol>

      <div className="card mt-10 bg-sunken text-sm">
        <p><strong>Method version {scoring.version}.</strong> {scoring.note}</p>
        <p className="mt-2 text-muted">
          If the method changes, past scores are recalculated with the new method so years stay comparable, and the
          change is explained here.
        </p>
      </div>
    </div>
    </>
  );
}
