import { getPublicAccount } from "@/lib/public-session";
import { currentPublicCopy } from "@/lib/public-copy";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Award, BookOpen, CheckCircle2, ClipboardList, Gauge, Radar } from "lucide-react";
import { BenchmarkBadge } from "@/components/BenchmarkBadge";
import { domainIcon } from "@/components/domain-icons";
import { cybersecurityNews, projectUpdates } from "./news/queries";
import { NewsCard } from "@/components/news";
import { CYBER_STATS, FACTS_CHECKED, INCIDENTS } from "@/lib/cyber-facts";
import { db } from "@/lib/db";
import { DOMAINS } from "@/lib/framework-data";
import { publishedScores, publishedYears, regionalAverage, verifiedWithoutSurvey } from "@/lib/public-data";
import { overallLevel } from "@/lib/scoring";

const STEPS = [
  { icon: ClipboardList, title: "Assess", text: "NRENs answer 19 questions across 7 domains, with evidence for each improvement." },
  { icon: Radar, title: "Verify", text: "Public registries (RPKI, DNSSEC, FIRST, eduGAIN…) independently check self-reported answers." },
  { icon: Gauge, title: "Score", text: "Domain levels from 1 to 5 combine into a Readiness Index from 0 to 100." },
  { icon: Award, title: "Improve", text: "Each NREN gets a yearly benchmark, a badge and a phased roadmap of next steps." },
];

const NREN_BENEFITS = [
  "Update your answers each year, with evidence for every improvement",
  "See your score improve once the project team has reviewed the update",
  "Get domain levels, recommendations and a phased improvement roadmap",
  "Receive a Readiness Benchmark badge for each published year",
];

export default async function Home() {
  const account = await getPublicAccount();
  const years = await publishedYears();
  const latest = years[years.length - 1];
  const scores = latest ? await publishedScores(latest) : [];
  const avg = regionalAverage(scores);
  const [news, cyberNews] = await Promise.all([projectUpdates(3), cybersecurityNews(3)]);
  const verified = await db.nren.count({ where: { active: true, consent: { not: "HIDDEN" }, checks: { some: {} } } });
  const round = latest ? await db.round.findUnique({ where: { year: latest } }) : null;
  const missing = latest ? await verifiedWithoutSurvey(latest) : 0;
  const lvl = avg ? overallLevel(avg.overall) : null;
  const questions = DOMAINS.reduce((n, d) => n + d.questions.length, 0);

  const STATS = [
    { value: scores.length || "–", label: latest ? `NRENs scored in ${latest}` : "NRENs benchmarked" },
    { value: verified, label: "NRENs technically verified" },
    { value: DOMAINS.length, label: "Security domains" },
    { value: questions, label: "Scored questions" },
  ];

  return (
    <>
      {/* ---------- Hero ---------- */}
      <section className="relative isolate overflow-hidden bg-footer text-white">
        <Image src="/images/site/photo-hacker-map.webp" alt="" fill priority sizes="100vw" className="-z-20 object-cover object-[65%_center]" />
        <div className="photo-overlay absolute inset-0 -z-10" aria-hidden />
        <div className="container-page relative grid gap-12 py-16 md:py-24 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div>
            <p className="eyebrow [--eyebrow-color:rgb(255_255_255/0.88)]">APNIC Foundation</p>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-balance sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
              How cyber-ready are Asia-Pacific{" "}
              <span className="bg-gradient-to-r from-sky-300 to-teal-300 bg-clip-text text-transparent">research and education networks?</span>
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/80">
              The APAC NREN Cybersecurity Readiness Benchmark measures each National Research and Education Network across
              7 operational security domains. A survey, public technical checks, document review and interviews feed one
              Readiness Index. {latest && `Technical checks cover ${verified} NRENs. In the ${latest} benchmark, ${scores.length} NRENs have published scores and ${missing} verified NRENs have yet to submit a survey.`}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              {latest ? (
                <Link href="/results" className="btn-primary px-5 py-2.5">See the {latest} benchmark <ArrowRight className="h-4 w-4" aria-hidden /></Link>
              ) : (
                <Link href="/framework" className="btn-primary px-5 py-2.5">How the benchmark works <ArrowRight className="h-4 w-4" aria-hidden /></Link>
              )}
              <Link href="/self-assessment" className="btn border border-white/25 bg-white/10 px-5 py-2.5 text-white backdrop-blur hover:bg-white/20">Assess your NREN in 15 minutes</Link>
            </div>
            <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-white/75">
              {["Free and open", "Validated at APAN62", "No NREN system is scanned"].map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-300" aria-hidden /> {t}</span>
              ))}
            </p>
          </div>

          <div className="relative">
            <div className="card relative p-6 text-ink shadow-float sm:p-8">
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
                  <p className="mt-3 text-sm">Level {lvl.level} · <strong>{lvl.name}</strong></p>
                  <ul className="mt-5 space-y-2 border-t border-line pt-5">
                    {DOMAINS.map((d) => (
                      <li key={d.key} className="grid grid-cols-[110px_1fr_32px] items-center gap-3 text-xs">
                        <span className="truncate text-muted">{d.short}</span>
                        <span className="h-1.5 rounded-full bg-sunken">
                          <span className="block h-1.5 rounded-full bg-brand" style={{ width: `${(avg.domains[d.key] / 5) * 100}%` }} />
                        </span>
                        <span className="text-right font-semibold tabular-nums">{avg.domains[d.key].toFixed(1)}</span>
                      </li>
                    ))}
                  </ul>
                  {round?.notes && <p className="mt-4 text-xs text-muted">{currentPublicCopy(round.notes)}</p>}
                </>
              ) : (
                <>
                  <p className="eyebrow">2026 baseline</p>
                  <p className="mt-3 text-2xl font-bold">Results coming soon</p>
                  <p className="mt-2 text-sm text-muted">The first benchmark is being finalised. Meanwhile, try the free self-assessment and see where your NREN stands.</p>
                  <ul className="mt-6 space-y-3 border-t border-line pt-5">
                    {DOMAINS.map((d) => {
                      const Icon = domainIcon(d.key);
                      return (
                        <li key={d.key} className="flex items-center gap-3 text-sm">
                          <span className="grid h-7 w-7 place-items-center rounded-md bg-brand-soft text-brand"><Icon className="h-4 w-4" aria-hidden /></span>
                          {d.name}
                        </li>
                      );
                    })}
                  </ul>
                  <Link href="/self-assessment" className="btn-primary mt-6 w-full">Start the self-assessment</Link>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Stats band ---------- */}
      <section aria-label="The benchmark in numbers" className="border-y border-line bg-paper">
        <dl className="container-page grid grid-cols-2 divide-line py-8 md:grid-cols-4 md:divide-x">
          {STATS.map((s) => (
            <div key={s.label} className="flex flex-col-reverse px-4 py-3 text-center md:py-0">
              <dt className="mt-1 text-sm text-muted">{s.label}</dt>
              <dd className="text-3xl font-extrabold tabular-nums tracking-tight text-brand sm:text-4xl">{s.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ---------- Why cybersecurity matters ---------- */}
      <section aria-labelledby="why-title" className="container-page py-20">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.15fr] lg:items-center">
          <div className="relative overflow-hidden rounded-3xl shadow-float">
            <Image src="/images/site/photo-hacker-lock.webp" alt="" width={1672} height={941} sizes="(min-width: 1024px) 45vw, 100vw" className="aspect-[4/3] w-full object-cover object-[35%_center]" />
            <div className="absolute inset-0 bg-gradient-to-t from-[rgb(5_16_29/0.92)] via-[rgb(5_16_29/0.35)] to-transparent" aria-hidden />
            <div className="absolute inset-x-0 bottom-0 p-6 text-white sm:p-8">
              <p className="eyebrow [--eyebrow-color:var(--accent)]">Most targeted sector</p>
              <p className="mt-2 text-2xl font-bold leading-snug">Education and research face more attacks than any other sector.</p>
            </div>
          </div>
          <div>
            <p className="eyebrow">Why it matters</p>
            <h2 id="why-title" className="mt-2 text-3xl font-bold tracking-tight">Why cybersecurity matters for NRENs</h2>
            <p className="mt-4 text-muted">
              An NREN connects a country&apos;s universities, research institutes and often schools. One breach or outage can cut
              thousands of students and researchers off at once, expose sensitive research data, and spread to every
              connected institution.
            </p>
            <p className="mt-4 text-muted">
              Many NRENs in the region run with small teams and tight budgets. That is exactly why knowing where you stand,
              and what to fix first, matters.
            </p>
          </div>
        </div>
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CYBER_STATS.map((st) => (
            <li key={st.label} className="card flex flex-col">
              <p className="text-3xl font-extrabold tracking-tight text-brand">{st.value}</p>
              <p className="mt-1 font-semibold leading-snug">{st.label}</p>
              <p className="mt-2 flex-1 text-sm text-muted">{st.detail}</p>
              <a href={st.url} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
                {st.source} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      </section>

      {/* ---------- Recent incidents ---------- */}
      <section aria-labelledby="incidents-title" className="relative isolate overflow-hidden bg-footer py-20 text-white">
        <Image src="/images/site/banner-globe.webp" alt="" fill sizes="100vw" className="-z-20 object-cover opacity-50" />
        <div className="photo-overlay-even absolute inset-0 -z-10" aria-hidden />
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="eyebrow [--eyebrow-color:var(--accent)]">Recent incidents</p>
              <h2 id="incidents-title" className="mt-2 text-3xl font-bold tracking-tight">What recent incidents teach us</h2>
              <p className="mt-3 text-white/75">Well-documented incidents from the past three years, and the benchmark domain each lesson belongs to.</p>
            </div>
            <Link href="/framework" className="inline-flex items-center gap-1 text-sm font-semibold text-sky-300 hover:underline">
              See the 7 domains <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          <ul className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {INCIDENTS.map((inc) => {
              const d = DOMAINS.find((x) => x.key === inc.domain);
              const Icon = domainIcon(inc.domain);
              return (
                <li key={inc.name} className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.06] backdrop-blur transition hover:border-white/25 hover:bg-white/[0.09]">
                  <div className="relative">
                    <Image src={`/images/site/${inc.image}.webp`} alt="" width={828} height={184} sizes="(min-width: 1024px) 25vw, (min-width: 768px) 50vw, 100vw" className="aspect-[16/9] w-full object-cover" />
                    <span className="absolute left-3 top-3 rounded-full bg-[rgb(5_16_29/0.75)] px-2.5 py-1 text-xs font-semibold backdrop-blur">{inc.when}</span>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="text-lg font-semibold">{inc.name}</h3>
                    <p className="mt-2 text-sm text-white/75">{inc.what}</p>
                    <div className="mt-4 flex-1 rounded-xl border border-white/10 bg-white/5 p-3">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-accent">
                        <Icon className="h-3.5 w-3.5" aria-hidden /> Lesson · {d?.short}
                      </p>
                      <p className="mt-1 text-sm">{inc.lesson}</p>
                    </div>
                    <a href={inc.url} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-sky-300 hover:underline">
                      Source: {inc.source} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-6 text-xs text-white/55">Figures from the linked reports, checked {FACTS_CHECKED}.</p>
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section className="container-page py-20">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow">How it works</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight">From survey to benchmark, every year</h2>
        </div>
        <ol className="relative mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <span className="absolute left-[12%] right-[12%] top-7 hidden h-px bg-gradient-to-r from-brand/10 via-brand/50 to-brand/10 lg:block" aria-hidden />
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative text-center">
              <span className="relative mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-brand/25 bg-paper text-brand shadow-card">
                <s.icon className="h-6 w-6" aria-hidden />
                <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-brand text-[11px] font-bold text-brand-ink">{i + 1}</span>
              </span>
              <p className="mt-5 text-lg font-semibold">{s.title}</p>
              <p className="mx-auto mt-2 max-w-[16rem] text-sm text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ---------- Domains ---------- */}
      <section className="border-y border-line bg-paper">
        <div className="container-page py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">The framework</p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight">Seven domains of readiness</h2>
            </div>
            <Link href="/framework" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
              How scores are calculated <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {DOMAINS.map((d, i) => {
              const Icon = domainIcon(d.key);
              const v = avg?.domains[d.key];
              return (
                <li key={d.key} className="card card-hover group flex flex-col">
                  <div className="flex items-start justify-between">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft text-brand transition group-hover:bg-brand group-hover:text-brand-ink">
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="text-xs font-semibold text-muted">0{i + 1}</span>
                  </div>
                  <p className="mt-4 font-semibold leading-tight">{d.name}</p>
                  <p className="mt-2 flex-1 text-sm text-muted">{d.description}</p>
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
            <li className="card flex flex-col justify-between bg-gradient-to-br from-brand to-brand-2 text-brand-ink">
              <p className="text-lg font-semibold leading-snug">See where your NREN stands in each domain</p>
              <Link href="/self-assessment" className="mt-6 inline-flex items-center gap-1 text-sm font-semibold">
                Free self-assessment <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </li>
          </ul>
        </div>
      </section>

      {/* ---------- For NRENs ---------- */}
      <section className="container-page grid gap-12 py-20 lg:grid-cols-2 lg:items-center">
        <div>
          <p className="eyebrow">For NRENs</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight">Track your readiness every year</h2>
          <p className="mt-4 text-muted">
            {account ? "Use the portal" : "Sign in to the NREN portal"} to update your answers each year and see your score improve after review.
          </p>
          <ul className="mt-6 space-y-3">
            {NREN_BENEFITS.map((b) => (
              <li key={b} className="flex gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden />
                <span>{b}</span>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/portal/signup" className="btn-primary">Request access</Link>
            <Link href={account?.href ?? "/portal/login"} className="btn-secondary">{account?.label ?? "Sign in"}</Link>
            <Link href="/guide" className="btn-ghost"><BookOpen className="h-4 w-4" aria-hidden /> How it works</Link>
          </div>
        </div>
        <div className="relative isolate overflow-hidden rounded-3xl shadow-float">
          <Image src="/images/site/banner-soc.webp" alt="" fill sizes="(min-width: 1024px) 45vw, 100vw" className="-z-20 object-cover" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[rgb(5_16_29/0.9)] via-[rgb(5_16_29/0.45)] to-[rgb(5_16_29/0.2)]" aria-hidden />
          <div className="flex min-h-[300px] flex-col items-center justify-end gap-3 px-6 py-8">
            <BenchmarkBadge name="Your NREN" year={latest ?? 2026} index={62} />
            <p className="text-xs text-white/70">Example badge. Each NREN&apos;s real badge appears on its scorecard.</p>
          </div>
        </div>
      </section>

      {/* ---------- News ---------- */}
      {news.length > 0 && (
        <section className="border-t border-line">
          <div className="container-page pt-20">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow">News</p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight">Latest updates</h2>
              </div>
              <Link href="/news" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
                All news <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            <ul className="mt-8 grid gap-5 md:grid-cols-3">
              {news.map((n) => (
                <li key={n.id}><NewsCard post={n} /></li>
              ))}
            </ul>
          </div>
        </section>
      )}
      {cyberNews.length > 0 && (
        <section aria-labelledby="cyber-news-heading" className="border-t border-line">
          <div className="container-page pt-20">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="cyber-news-heading" className="text-3xl font-bold tracking-tight">Cybersecurity News</h2>
              <Link href="/news?tab=cybersecurity" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
                All cybersecurity news <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            <ul className="mt-8 grid gap-5 md:grid-cols-3">
              {cyberNews.map((post) => <li key={post.id}><NewsCard post={post} /></li>)}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}
