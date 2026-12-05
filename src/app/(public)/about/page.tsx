import { currentPublicCopy } from "@/lib/public-copy";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, HandCoins, Users } from "lucide-react";
import { PublicPageHeader } from "@/components/PublicPageHeader";
import { db } from "@/lib/db";
import { DOMAINS } from "@/lib/framework-data";
import { publicIdentity, publishedYears, verifiedWithoutSurvey } from "@/lib/public-data";

export const metadata = { title: "About the project" };

const TIMELINE = [
  { when: "2026 Q2", what: "Framework and survey designed; NRENs invited" },
  { when: "2026 Q3", what: "Survey, technical verification and interviews; Readiness Index presented at APAN62" },
  { when: "30 Nov 2026", what: "2026 baseline results, tools and website published (end of fellowship)" },
  { when: "2027", what: "First annual update round through the NREN portal" },
];

export default async function About() {
  const page = await db.page.findUnique({ where: { key: "about" } });
  const nrens = await db.nren.findMany({ where: { active: true, consent: { not: "HIDDEN" } }, orderBy: { name: "asc" } });
  const verified = await db.nren.count({ where: { active: true, consent: { not: "HIDDEN" }, checks: { some: {} } } });
  const year = (await publishedYears()).at(-1);
  const [scored, missing] = year ? await Promise.all([
    db.scoreRecord.count({ where: { published: true, round: { year }, nren: { active: true, consent: { not: "HIDDEN" } } } }),
    verifiedWithoutSurvey(year),
  ]) : [0, 0];
  const named = nrens.map(publicIdentity).filter((n) => n.named);
  const anonCount = nrens.length - named.length;
  const paragraphs = currentPublicCopy(page?.body ?? "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const questions = DOMAINS.reduce((n, d) => n + d.questions.length, 0);

  const GLANCE = [
    { value: DOMAINS.length, label: "security domains" },
    { value: questions, label: "scored questions" },
    { value: verified, label: "NRENs verified" },
    { value: 4, label: "evidence streams" },
  ];

  return (
    <>
      <PublicPageHeader image="banner-globe" eyebrow="APNIC Foundation" title={page?.title ?? "About the project"} crumb="About" />

      <div className="container-page py-12">
        <div className="grid gap-12 lg:grid-cols-[1.6fr_1fr]">
          {/* Story */}
          <article className="max-w-prose">
            {paragraphs.map((p, i) => (
              <p key={i} className={`whitespace-pre-line ${i === 0 ? "text-xl leading-relaxed font-medium text-ink" : "mt-5 text-lg leading-8 text-ink/90"}`}>
                {p}
              </p>
            ))}
          </article>

          {/* Side panel */}
          <aside className="space-y-5">
            <div className="card overflow-hidden p-0">
              <p className="border-b border-line px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted">At a glance</p>
              <dl className="grid grid-cols-2">
                {GLANCE.map((g, i) => (
                  <div key={g.label} className={`flex flex-col-reverse p-5 ${i % 2 === 0 ? "border-r border-line" : ""} ${i < 2 ? "border-b border-line" : ""}`}>
                    <dt className="mt-1 text-sm text-muted">{g.label}</dt>
                    <dd className="text-3xl font-extrabold tabular-nums text-brand">{g.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <Link href="/contact" className="card card-hover group flex items-center gap-4">
              <Image src="/images/roshan-ragel.jpg" alt="" width={600} height={750} sizes="56px" className="h-16 w-14 shrink-0 rounded-xl object-cover" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold uppercase tracking-[0.14em] text-muted">Research Fellow</span>
                <span className="block font-semibold">Prof. Roshan G. Ragel</span>
                <span className="block text-sm text-muted">Consultant CEO, LEARN</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-brand" aria-hidden />
            </Link>

            <div className="card flex gap-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><HandCoins className="h-5 w-5" aria-hidden /></span>
              <div>
                <h2 className="font-semibold">Funding</h2>
                <p className="mt-1 text-sm text-muted">Supported by the APNIC Foundation.</p>
              </div>
            </div>

            <div className="card">
              <div className="flex items-center gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><Users className="h-5 w-5" aria-hidden /></span>
                <div>
                  <h2 className="font-semibold">Participating NRENs</h2>
                  <p className="text-sm text-muted">Technical checks cover {verified} NRENs.{year && ` In ${year}, ${scored} NRENs have published scores and ${missing} verified NRENs have yet to submit a survey.`}</p>
                </div>
              </div>
              {named.length > 0 && (
                <ul className="mt-4 space-y-1.5 border-t border-line pt-4 text-sm">
                  {named.map((n) => (
                    <li key={n.publicSlug}>
                      {n.fullName} <span className="text-muted">({n.country})</span>
                    </li>
                  ))}
                </ul>
              )}
              {anonCount > 0 && (
                <p className="mt-4 rounded-lg bg-sunken p-3 text-sm text-muted">
                  {named.length > 0 ? `Plus ${anonCount}` : anonCount} NREN{anonCount === 1 ? "" : "s"} taking part anonymously.
                </p>
              )}
            </div>
          </aside>
        </div>

        {/* Timeline */}
        <section aria-labelledby="timeline-title" className="mt-20">
          <p className="eyebrow">Milestones</p>
          <h2 id="timeline-title" className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Timeline</h2>
          <ol className="relative mt-10 grid gap-8 border-l-2 border-brand/30 pl-8 lg:grid-cols-4 lg:gap-6 lg:border-l-0 lg:pl-0">
            <span className="absolute left-0 right-0 top-[11px] hidden h-0.5 bg-gradient-to-r from-brand/30 via-brand/70 to-brand-2/40 lg:block" aria-hidden />
            {TIMELINE.map((t, i) => {
              const now = i === 2;
              return (
                <li key={t.when} className="relative">
                  <span
                    className={`absolute -left-[42px] top-0.5 grid h-6 w-6 place-items-center rounded-full border-2 lg:static ${now ? "border-accent bg-accent" : "border-brand bg-paper"}`}
                    aria-hidden
                  >
                    <span className={`h-2 w-2 rounded-full ${now ? "bg-accent-ink" : "bg-brand"}`} />
                  </span>
                  <div className="lg:mt-5">
                    <p className={`text-sm font-semibold ${now ? "text-accent" : "text-brand"}`}>{t.when}</p>
                    <p className="mt-1">{t.what}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </>
  );
}
