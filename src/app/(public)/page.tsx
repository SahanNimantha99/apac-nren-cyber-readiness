import Link from "next/link";
import {
  ArrowRight, Award, BookOpen, Building2, ClipboardList, Gauge, Globe, Network, Radar, ShieldCheck, Siren, Users,
} from "lucide-react";
import { db } from "@/lib/db";
import { DOMAINS } from "@/lib/framework-data";
import { publishedScores, publishedYears, regionalAverage } from "@/lib/public-data";
import { overallLevel } from "@/lib/scoring";

const DOMAIN_ICONS = [Building2, Radar, Siren, Network, Users, ShieldCheck, Globe];

const STEPS = [
  { icon: ClipboardList, title: "Assess", text: "NRENs answer 19 questions across 7 domains, with evidence for each improvement." },
  { icon: Radar, title: "Verify", text: "Public registries (RPKI, DNSSEC, FIRST, eduGAIN…) independently check self-reported answers." },
  { icon: Gauge, title: "Score", text: "Domain levels from 1 to 5 combine into a Readiness Index from 0 to 100." },
  { icon: Award, title: "Improve", text: "Each NREN gets a yearly benchmark, a badge and a phased roadmap of next steps." },
];

export default async function Home() {
  const years = await publishedYears();
  const latest = years[years.length - 1];
  const scores = latest ? await publishedScores(latest) : [];
  const avg = regionalAverage(scores);
  const news = await db.newsPost.findMany({ where: { published: true }, orderBy: { publishedAt: "desc" }, take: 3 });
  const verified = await db.nren.count({ where: { active: true, checks: { some: {} } } });
  const round = latest ? await db.round.findUnique({ where: { year: latest } }) : null;
  const lvl = avg ? overallLevel(avg.overall) : null;

  return (
    <>
      {/* ---------- Hero ---------- */}
      <section className="hero-bg relative overflow-hidden border-b border-line">
        <div className="grid-pattern absolute inset-0" aria-hidden />
        <div className="container-page relative grid gap-12 py-16 md:py-24 lg:grid-cols-[1.25fr_1fr] lg:items-center">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-brand/25 bg-paper/70 px-3 py-1 text-xs font-semibold text-brand">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden /> ISIF Asia Fellowship · APNIC Foundation
            </p>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-balance sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
              How cyber-ready are Asia-Pacific{" "}
              <span className="bg-gradient-to-r from-brand to-brand-2 bg-clip-text text-transparent">research and education networks?</span>
            </h1>
            <p className="lead mt-6 max-w-2xl">
              The APAC NREN Cybersecurity Readiness Benchmark measures each National Research and Education Network across
              7 operational security domains. A survey, public technical checks, document review and interviews feed one
              Readiness Index, and NRENs update it every year to track their progress.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              {latest ? (
                <Link href="/results" className="btn-primary px-5 py-2.5">See the {latest} benchmark <ArrowRight className="h-4 w-4" aria-hidden /></Link>
              ) : (
                <Link href="/framework" className="btn-primary px-5 py-2.5">How the benchmark works <ArrowRight className="h-4 w-4" aria-hidden /></Link>
              )}
              <Link href="/self-assessment" className="btn-secondary px-5 py-2.5">Assess your NREN in 15 minutes</Link>
            </div>
          </div>

          <div className="card relative p-6 shadow-float sm:p-8">
            {avg && lvl ? (
              <>
                <p className="eyebrow">{latest} regional average</p>
                <div className="mt-4 flex items-end gap-4">
                  <p className="text-7xl font-extrabold tabular-nums tracking-tight text-brand">{avg.overall.toFixed(0)}</p>
                  <p className="pb-3 text-muted">
                    <span className="block text-lg font-semibold text-ink">/ 100</span>
                    Readiness Index
                  </p>
                </div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-sunken">
                  <div className="h-full rounded-full bg-gradient-to-r from-brand to-brand-2" style={{ width: `${avg.overall}%` }} />
                </div>
                <p className="mt-3 text-sm">
                  Level {lvl.level} · <strong>{lvl.name}</strong>
                </p>
                {round?.notes && <p className="mt-2 text-xs text-muted">{round.notes}</p>}
              </>
            ) : (
              <>
                <p className="eyebrow">2026 baseline</p>
                <p className="mt-3 text-2xl font-bold">Results coming soon</p>
                <p className="mt-2 text-sm text-muted">The first benchmark is being finalised. Meanwhile, try the free self-assessment.</p>
              </>
            )}
            <dl className="mt-6 grid grid-cols-3 gap-3 border-t border-line pt-5 text-center">
              {[
                { label: "Benchmarked", value: scores.length },
                { label: "Verified", value: verified },
                { label: "Domains", value: DOMAINS.length },
              ].map((s) => (
                <div key={s.label}>
                  <dd className="text-2xl font-bold tabular-nums">{s.value}</dd>
                  <dt className="text-xs text-muted">{s.label}</dt>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section className="container-page py-16">
        <p className="eyebrow">How it works</p>
        <h2 className="h2 mt-2">From survey to benchmark, every year</h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card relative">
              <span className="absolute right-5 top-4 text-4xl font-extrabold text-line" aria-hidden>{i + 1}</span>
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-soft text-brand">
                <s.icon className="h-5 w-5" aria-hidden />
              </span>
              <p className="mt-4 font-semibold">{s.title}</p>
              <p className="mt-1 text-sm text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ---------- Domains ---------- */}
      <section className="border-y border-line bg-paper">
        <div className="container-page py-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">The framework</p>
              <h2 className="h2 mt-2">Seven domains of readiness</h2>
            </div>
            <Link href="/framework" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
              How scores are calculated <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {DOMAINS.map((d, i) => {
              const Icon = DOMAIN_ICONS[i] ?? ShieldCheck;
              const v = avg?.domains[d.key];
              return (
                <li key={d.key} className="card card-hover flex flex-col">
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-soft text-brand">
                      <Icon className="h-[18px] w-[18px]" aria-hidden />
                    </span>
                    <p className="font-semibold leading-tight">{d.name}</p>
                  </div>
                  <p className="mt-3 flex-1 text-sm text-muted">{d.description}</p>
                  {v !== undefined && (
                    <div className="mt-4">
                      <div className="flex justify-between text-xs text-muted">
                        <span>Regional average</span>
                        <span className="font-semibold text-ink tabular-nums">{v.toFixed(1)} / 5</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sunken">
                        <div className="h-full rounded-full bg-brand" style={{ width: `${(v / 5) * 100}%` }} />
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ---------- NRENs + news ---------- */}
      <section className="container-page grid gap-6 py-16 lg:grid-cols-[1.2fr_1fr]">
        <div className="card relative overflow-hidden p-8">
          <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand-soft" aria-hidden />
          <div className="relative">
            <p className="eyebrow">For NRENs</p>
            <h2 className="h2 mt-2">Track your readiness every year</h2>
            <p className="mt-3 max-w-xl text-muted">
              Sign in to the portal to update your answers each year, add evidence and see your score improve after review.
              Each NREN receives a Readiness Benchmark badge for its published year.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/portal/login" className="btn-primary">Sign in</Link>
              <Link href="/portal/signup" className="btn-secondary">Request access</Link>
              <Link href="/guide" className="btn-ghost"><BookOpen className="h-4 w-4" aria-hidden /> How it works</Link>
            </div>
          </div>
        </div>
        <div className="card p-8">
          <div className="flex items-center justify-between">
            <h2 className="h2">Latest news</h2>
            <Link href="/news" className="text-sm font-semibold text-brand hover:underline">All news</Link>
          </div>
          <ul className="mt-5 divide-y divide-line">
            {news.map((n) => (
              <li key={n.id} className="py-3 first:pt-0 last:pb-0">
                <Link href={`/news/${n.slug}`} className="font-medium hover:text-brand">{n.title}</Link>
                <p className="mt-0.5 text-xs text-muted">{n.publishedAt.toLocaleDateString("en-GB", { dateStyle: "medium" })}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
