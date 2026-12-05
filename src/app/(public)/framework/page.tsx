import Link from "next/link";
import { ArrowRight, ChevronDown, ClipboardList, FileSearch, MessagesSquare, Radar, Sigma } from "lucide-react";
import { domainIcon } from "@/components/domain-icons";
import { PublicPageHeader } from "@/components/PublicPageHeader";
import { DOMAINS, MATURITY_LEVELS, PUBLIC_CHECKS, ROADMAP } from "@/lib/framework-data";
import { getScoringSettings } from "@/lib/scoring";

export const metadata = { title: "Framework and method" };

const checkerRows = Object.entries(PUBLIC_CHECKS).flatMap(([key, check]) => {
  if (key === "DNSSEC") return [
    { ...check, source: "Google Public DNS / Cloudflare DNS" },
    { label: "Country DNSSEC validation (7-day context)", domain: check.domain, source: "APNIC Labs DNSSEC statistics" },
  ];
  if (key === "RPKI") return [{ ...check, source: "Hurricane Electric BGP Toolkit (bgp.he.net)" }];
  if (key === "ROV") return [{ ...check, label: "ROV filtering measurement" }];
  return [check];
});

const STREAMS = [
  { icon: ClipboardList, name: "Structured survey", text: "19 scored questions across the 7 domains, answered by up to three people per NREN (Director/CEO, Technical Lead, NOC/CSIRT Lead)." },
  { icon: Radar, name: "Technical verification", text: "Passive checks of public registries (RPKI, ROV, domain DNSSEC, country-level DNSSEC validation, FIRST, APCERT, Trusted Introducer, eduGAIN) that cannot be self-reported away." },
  { icon: FileSearch, name: "Document review", text: "Policies, plans and logs shared by NRENs are checked against the survey claim they support." },
  { icon: MessagesSquare, name: "Interviews", text: "Semi-structured interviews with NREN leaders and staff explain the numbers and test surprising results." },
];

const SECTIONS = [
  { id: "levels", label: "Maturity levels" },
  { id: "domains", label: "The 7 domains" },
  { id: "evidence", label: "Four evidence streams" },
  { id: "index", label: "How the index is calculated" },
  { id: "checks", label: "Public technical checks" },
  { id: "roadmap", label: "Resilience roadmap" },
  { id: "version", label: "Method version" },
];

function SectionTitle({ id, eyebrow, title, intro }: { id: string; eyebrow: string; title: string; intro?: string }) {
  return (
    <div className="max-w-3xl">
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={`${id}-title`} className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{title}</h2>
      {intro && <p className="mt-3 text-muted">{intro}</p>}
    </div>
  );
}

export default async function Framework() {
  const scoring = await getScoringSettings();
  const totalW = Object.values(scoring.weights).reduce((s, w) => s + w, 0);
  const maxW = Math.max(...DOMAINS.map((d) => scoring.weights[d.key] ?? 1));

  return (
    <>
      <PublicPageHeader
        image="banner-shield-stream"
        eyebrow="Method"
        title="Framework and method"
        intro="Every NREN is assessed in 7 operational security domains. Each domain gets a maturity level from 1 to 5, and the levels are combined into a Readiness Index from 0 to 100. The framework is rooted in the GÉANT Security Baseline and ENISA models, adapted for lower-resourced Asia-Pacific NRENs and validated with the community at APAN62."
      >
        <Link href="/self-assessment" className="btn-primary">Try the free self-assessment <ArrowRight className="h-4 w-4" aria-hidden /></Link>
        <a href="#index" className="btn-secondary">How the index is calculated</a>
      </PublicPageHeader>

      <div className="container-page grid gap-10 py-12 lg:grid-cols-[220px_1fr]">
        {/* Contents */}
        <nav aria-label="On this page" className="hidden lg:block">
          <div className="sticky top-24">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">On this page</p>
            <ul className="mt-3 space-y-1 border-l border-line text-sm">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-muted transition hover:border-brand hover:text-ink">{s.label}</a>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        <div className="min-w-0 space-y-20">
          {/* Maturity levels: a staircase */}
          <section id="levels" aria-labelledby="levels-title" className="scroll-mt-24">
            <SectionTitle id="levels" eyebrow="The scale" title="Maturity levels" intro="Each domain, and the benchmark as a whole, is placed on the same five-level scale." />
            <ol className="mt-8 grid items-end gap-3 sm:grid-cols-5">
              {MATURITY_LEVELS.map((m) => (
                <li key={m.level} className="card flex flex-col p-4" style={{ minHeight: `${150 + m.level * 22}px` }}>
                  <div className="flex items-center gap-2">
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-brand to-brand-2 text-base font-extrabold text-brand-ink" style={{ opacity: 0.45 + m.level * 0.11 }}>
                      {m.level}
                    </span>
                    <p className="font-semibold">{m.name}</p>
                  </div>
                  <p className="mt-3 text-sm text-muted">{m.text}</p>
                  <span className="mt-auto block h-1 rounded-full bg-sunken pt-0">
                    <span className="block h-1 rounded-full bg-brand" style={{ width: `${m.level * 20}%` }} />
                  </span>
                </li>
              ))}
            </ol>
          </section>

          {/* Domains */}
          <section id="domains" aria-labelledby="domains-title" className="scroll-mt-24">
            <SectionTitle id="domains" eyebrow="What is measured" title="The 7 domains" intro="Open a domain to see what each maturity level looks like in practice, and the standards it draws on." />
            <div className="mt-8 space-y-3">
              {DOMAINS.map((d, i) => {
                const Icon = domainIcon(d.key);
                const pct = ((scoring.weights[d.key] ?? 1) / totalW) * 100;
                return (
                  <details key={d.key} className="card group p-0" open={i === 0}>
                    <summary className="flex cursor-pointer list-none items-center gap-4 p-5 [&::-webkit-details-marker]:hidden">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                        <Icon className="h-5 w-5" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold text-muted">Domain {i + 1}</span>
                        <span className="block text-lg font-semibold leading-tight">{d.name}</span>
                      </span>
                      <span className="hidden w-40 shrink-0 sm:block">
                        <span className="flex justify-between text-xs text-muted">
                          <span>{d.questions.length} questions</span>
                          <span className="font-semibold text-ink">{pct.toFixed(0)}% weight</span>
                        </span>
                        <span className="mt-1.5 block h-1.5 rounded-full bg-sunken">
                          <span className="block h-1.5 rounded-full bg-brand" style={{ width: `${((scoring.weights[d.key] ?? 1) / maxW) * 100}%` }} />
                        </span>
                      </span>
                      <ChevronDown className="h-5 w-5 shrink-0 text-muted transition group-open:rotate-180" aria-hidden />
                    </summary>
                    <div className="border-t border-line p-5">
                      <p>{d.description}</p>
                      <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Reference standards">
                        {d.standards.split(",").map((s) => (
                          <li key={s} className="rounded-md bg-sunken px-2 py-0.5 text-xs font-medium text-muted">{s.trim()}</li>
                        ))}
                      </ul>
                      <ol className="mt-5 grid gap-2">
                        {d.levels.map((text, l) => (
                          <li key={l} className="grid grid-cols-[120px_1fr] gap-4 rounded-lg border border-line p-3 text-sm sm:grid-cols-[150px_1fr]">
                            <span className="flex items-center gap-2 font-semibold">
                              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-xs font-bold text-ink" style={{ background: `var(--heat-${l + 1})` }}>{l + 1}</span>
                              {MATURITY_LEVELS[l].name}
                            </span>
                            <span className="text-muted">{text}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </details>
                );
              })}
            </div>
          </section>

          {/* Evidence */}
          <section id="evidence" aria-labelledby="evidence-title" className="scroll-mt-24">
            <SectionTitle
              id="evidence"
              eyebrow="How it is measured"
              title="Four evidence streams"
              intro="Self-reported answers alone tend to overstate security. The benchmark triangulates four sources (explanatory sequential mixed methods)."
            />
            <ul className="mt-8 grid gap-4 sm:grid-cols-2">
              {STREAMS.map((s, i) => (
                <li key={s.name} className="card card-hover flex gap-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><s.icon className="h-5 w-5" aria-hidden /></span>
                  <span>
                    <span className="block text-xs font-semibold text-muted">Stream {i + 1}</span>
                    <span className="block font-semibold">{s.name}</span>
                    <span className="mt-1 block text-sm text-muted">{s.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* Index */}
          <section id="index" aria-labelledby="index-title" className="scroll-mt-24">
            <SectionTitle id="index" eyebrow="Scoring" title="How the Readiness Index is calculated" />
            <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
              <ol className="space-y-4">
                {[
                  <>Each answer is a statement that maps to a maturity level from 1 to 5.</>,
                  <><strong>Domain level</strong> = the average of that domain&apos;s answered questions. A blank or &ldquo;don&apos;t know&rdquo; is left out, not counted as Level 1.</>,
                  <>
                    <strong>Readiness Index</strong> = the equal average of the seven domain scores. Each domain score is its average level multiplied by 20.
                    The overall score appears only when every domain has at least one answer; Level 1 gives 20/100 and Level 5 gives 100/100.
                  </>,
                  <>Answers that public data can check are marked <strong>verified</strong> once the project team confirms them. Verified and self-reported results are shown differently on scorecards.</>,
                  <>NRENs update their answers in the portal every year, with evidence. Scores change only after the project team reviews the update, and can go down too, for example when a certification lapses.</>,
                ].map((item, i) => (
                  <li key={i} className="flex gap-4">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-brand-ink">{i + 1}</span>
                    <p className="pt-1">{item}</p>
                  </li>
                ))}
              </ol>
              <aside className="card self-start bg-sunken">
                <p className="flex items-center gap-2 text-sm font-semibold"><Sigma className="h-4 w-4 text-brand" aria-hidden /> The formula</p>
                <p className="mt-4 rounded-lg border border-line bg-paper p-4 text-center font-mono text-sm leading-relaxed">
                  Index = (20 × M₁ + … + 20 × M₇) / 7
                </p>
                <p className="mt-3 text-sm text-muted">
                  Each M is a domain’s average answered level, from 1 to 5. All seven domains have equal weight. Blank answers are excluded and verification does not add points.
                </p>
              </aside>
            </div>
          </section>

          {/* Checks */}
          <section id="checks" aria-labelledby="checks-title" className="scroll-mt-24">
            <SectionTitle id="checks" eyebrow="Independent evidence" title="Public technical checks" intro="All checks are passive look-ups of public registries; no NREN system is ever scanned." />
            <div className="mt-8 overflow-x-auto rounded-xl border border-line bg-paper shadow-card">
              <table className="table min-w-[640px]">
                <thead><tr><th>Check</th><th>Domain</th><th>Public source</th></tr></thead>
                <tbody>
                  {checkerRows.map((c) => {
                    const d = DOMAINS.find((x) => x.key === c.domain);
                    const Icon = domainIcon(c.domain);
                    return (
                      <tr key={c.label}>
                        <td className="font-medium">{c.label}</td>
                        <td><span className="pill bg-brand-soft text-brand"><Icon className="h-3.5 w-3.5" aria-hidden /> {d?.short}</span></td>
                        <td className="text-muted">{c.source}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Roadmap */}
          <section id="roadmap" aria-labelledby="roadmap-title" className="scroll-mt-24">
            <SectionTitle id="roadmap" eyebrow="Improving" title="Phased resilience roadmap" intro="Every recommendation is placed on one of four stages, from free quick wins to long-term maturity." />
            <ol className="relative mt-10 grid gap-6 lg:grid-cols-4">
              <span className="absolute left-0 right-0 top-[18px] hidden h-px bg-gradient-to-r from-brand/20 via-brand/60 to-brand-2/60 lg:block" aria-hidden />
              {ROADMAP.map((r, i) => (
                <li key={r.stage} className="relative">
                  <span className="relative grid h-9 w-9 place-items-center rounded-full border-2 border-brand bg-paper text-sm font-bold text-brand">{i + 1}</span>
                  <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-brand">{r.when}</p>
                  <p className="mt-1 text-lg font-semibold">{r.stage}</p>
                  <p className="mt-1 text-sm text-muted">{r.focus}</p>
                </li>
              ))}
            </ol>
          </section>

          {/* Version */}
          <section id="version" aria-label="Method version" className="scroll-mt-24">
            <div className="card flex flex-col gap-3 border-brand/30 bg-brand-soft sm:flex-row sm:items-start">
              <span className="pill shrink-0 bg-brand px-3 py-1 text-sm text-brand-ink">Method {scoring.version}</span>
              <div className="text-sm">
                <p>{scoring.note}</p>
                <p className="mt-2 text-muted">
                  If the method changes, past scores are recalculated with the new method so years stay comparable, and the change is explained here.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
