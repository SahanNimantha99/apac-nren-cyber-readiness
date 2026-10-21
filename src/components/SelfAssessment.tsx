"use client";

import Link from "next/link";
import {
  ArrowLeft, ArrowRight, Building2, Check, ChartColumn, Globe, Lock, Network, Printer, Radar, RotateCcw, ShieldCheck,
  Siren, Target, Users,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { DOMAINS, MATURITY_LEVELS, ROADMAP, type Option } from "@/lib/framework-data";
import { computeAll, nextSteps, overallLevel, type Aggregation } from "@/lib/scoring-core";

type Q = { code: string; domainKey: string; text: string; help: string | null; options: Option[] };
type Regional = { overall: number; domains: Record<string, number> } | null;

const ICONS = [Building2, Radar, Siren, Network, Users, ShieldCheck, Globe];
const RESULTS = DOMAINS.length; // step index of the results view

/**
 * Public self-assessment: one domain per step, then a results view.
 * Runs entirely in the browser; answers are never sent or stored.
 */
export function SelfAssessment({
  questions,
  weights,
  aggregation,
  regional,
  year,
}: {
  questions: Q[];
  weights: Record<string, number>;
  aggregation: Aggregation;
  regional: Regional;
  year: number | null;
}) {
  const [levels, setLevels] = useState<Record<string, number>>({});
  const [step, setStep] = useState(0);
  const topRef = useRef<HTMLDivElement>(null);

  const answers = useMemo(
    () => Object.entries(levels).filter(([, l]) => l > 0).map(([questionCode, level]) => ({ questionCode, level })),
    [levels],
  );
  const result = useMemo(() => computeAll(answers, weights, aggregation), [answers, weights, aggregation]);
  const steps = useMemo(() => nextSteps(answers, questions), [answers, questions]);
  const answeredCount = Object.keys(levels).length;
  const byDomain = (key: string) => questions.filter((q) => q.domainKey === key);
  const domainDone = (key: string) => byDomain(key).every((q) => q.code in levels);
  const domainScored = (key: string) => byDomain(key).some((q) => levels[q.code] > 0);

  const go = (i: number) => {
    setStep(i);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const restart = () => {
    setLevels({});
    go(0);
  };

  return (
    <div ref={topRef} className="scroll-mt-20 space-y-6">
      <Stepper step={step} go={go} domainDone={domainDone} answered={answeredCount} total={questions.length} />

      {step < RESULTS ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <DomainStep
            index={step}
            questions={byDomain(DOMAINS[step].key)}
            levels={levels}
            setLevel={(code, l) => setLevels((s) => ({ ...s, [code]: l }))}
            onBack={() => go(step - 1)}
            onNext={() => go(step + 1)}
          />
          <LiveSummary
            result={result}
            hasAnswers={answers.length > 0}
            domainScored={domainScored}
            regional={regional}
            year={year}
            current={step}
            go={go}
          />
        </div>
      ) : (
        <Results
          result={result}
          answers={answers.length}
          answered={answeredCount}
          total={questions.length}
          steps={steps}
          domainScored={domainScored}
          regional={regional}
          year={year}
          review={() => go(0)}
          restart={restart}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- stepper

function Stepper({
  step, go, domainDone, answered, total,
}: { step: number; go: (i: number) => void; domainDone: (k: string) => boolean; answered: number; total: number }) {
  return (
    <nav aria-label="Assessment progress" className="card p-4 print:hidden sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <p className="font-semibold">
          {step < RESULTS ? <>Domain {step + 1} of {DOMAINS.length}: {DOMAINS[step].name}</> : "Your results"}
        </p>
        <p className="tabular-nums text-muted">{answered} of {total} answered</p>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={answered} aria-label="Questions answered">
        <div className="h-full rounded-full bg-gradient-to-r from-brand to-brand-2 transition-all" style={{ width: `${(answered / total) * 100}%` }} />
      </div>
      <ol className="mt-4 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
        {DOMAINS.map((d, i) => {
          const done = domainDone(d.key);
          const current = i === step;
          return (
            <li key={d.key} className="shrink-0">
              <button
                type="button"
                onClick={() => go(i)}
                aria-current={current ? "step" : undefined}
                className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${current ? "border-brand bg-brand text-brand-ink" : done ? "border-brand/30 bg-brand-soft text-brand" : "border-line bg-paper text-muted hover:border-brand/40 hover:text-ink"}`}
              >
                <span className={`grid h-5 w-5 place-items-center rounded-full text-[10px] ${current ? "bg-paper/25" : done ? "bg-brand text-brand-ink" : "bg-sunken"}`}>
                  {done && !current ? <Check className="h-3 w-3" aria-hidden /> : i + 1}
                </span>
                {d.short}
                {done && <span className="sr-only"> (complete)</span>}
              </button>
            </li>
          );
        })}
        <li className="shrink-0">
          <button
            type="button"
            onClick={() => go(RESULTS)}
            aria-current={step === RESULTS ? "step" : undefined}
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${step === RESULTS ? "border-accent bg-accent text-accent-ink" : "border-accent/40 bg-accent-soft text-ink hover:border-accent"}`}
          >
            <ChartColumn className="h-3.5 w-3.5" aria-hidden /> Results
          </button>
        </li>
      </ol>
    </nav>
  );
}

// ---------------------------------------------------------------- one domain

function DomainStep({
  index, questions, levels, setLevel, onBack, onNext,
}: {
  index: number;
  questions: Q[];
  levels: Record<string, number>;
  setLevel: (code: string, level: number) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const d = DOMAINS[index];
  const Icon = ICONS[index] ?? ShieldCheck;
  const answered = questions.filter((q) => q.code in levels).length;
  const last = index === DOMAINS.length - 1;

  return (
    <section aria-labelledby={`domain-${d.key}`} className="card p-0">
      <header className="flex items-start gap-4 border-b border-line p-5 sm:p-6">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
          <Icon className="h-6 w-6" aria-hidden />
        </span>
        <div>
          <p className="eyebrow">Domain {index + 1}</p>
          <h2 id={`domain-${d.key}`} className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">{d.name}</h2>
          <p className="mt-1 text-sm text-muted">{d.description}</p>
        </div>
      </header>

      <div className="divide-y divide-line">
        {questions.map((q, qi) => (
          <fieldset key={q.code} className="p-5 sm:p-6">
            <legend className="sr-only">Question {q.code}</legend>
            <p className="flex gap-3 font-semibold leading-snug">
              <span className="mt-0.5 shrink-0 rounded-md bg-sunken px-2 py-0.5 text-xs font-bold tabular-nums text-muted">{q.code}</span>
              <span>{q.text}</span>
            </p>
            {q.help && <p className="mt-2 pl-12 text-sm text-muted">{q.help}</p>}
            <p className="mt-1 pl-12 text-xs text-muted">Question {qi + 1} of {questions.length} · choose the statement that fits best today</p>
            <div className="mt-4 grid gap-2">
              {q.options.map((o) => {
                const checked = levels[q.code] === o.level;
                return (
                  <label
                    key={o.level}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-sm transition ${checked ? "border-brand bg-brand-soft shadow-card" : "border-line bg-paper hover:border-brand/40 hover:bg-sunken/60"}`}
                  >
                    <input type="radio" name={q.code} checked={checked} onChange={() => setLevel(q.code, o.level)} className="peer sr-only" />
                    <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 transition peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40 ${checked ? "border-brand bg-brand" : "border-line-strong"}`} aria-hidden>
                      {checked && <Check className="h-3 w-3 text-brand-ink" strokeWidth={3} />}
                    </span>
                    <span className={checked ? "text-ink" : ""}>{o.label}</span>
                  </label>
                );
              })}
              <label className={`flex cursor-pointer items-center gap-3 rounded-xl border border-dashed p-3 text-sm transition ${levels[q.code] === 0 ? "border-line-strong bg-sunken text-ink" : "border-line text-muted hover:bg-sunken/60"}`}>
                <input type="radio" name={q.code} checked={levels[q.code] === 0} onChange={() => setLevel(q.code, 0)} className="peer sr-only" />
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40 ${levels[q.code] === 0 ? "border-muted bg-muted" : "border-line-strong"}`} aria-hidden>
                  {levels[q.code] === 0 && <Check className="h-3 w-3 text-paper" strokeWidth={3} />}
                </span>
                Don&apos;t know (left out of the score)
              </label>
            </div>
          </fieldset>
        ))}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-sunken/50 p-4 sm:px-6">
        <button type="button" onClick={onBack} disabled={index === 0} className="btn-secondary">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Previous
        </button>
        <p className="text-sm text-muted">{answered} of {questions.length} answered in this domain</p>
        <button type="button" onClick={onNext} className="btn-primary">
          {last ? "See my results" : <>Next: {DOMAINS[index + 1].short}</>} <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
      </footer>
    </section>
  );
}

// ---------------------------------------------------------------- live summary

function ScoreRing({ value, size = 132, label }: { value: number | null; size?: number; label: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={label}>
      <defs>
        <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--brand)" />
          <stop offset="1" stopColor="var(--brand-2)" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r={r} fill="none" stroke="var(--sunken)" strokeWidth="10" />
      {value !== null && (
        <circle
          cx="60" cy="60" r={r} fill="none" stroke="url(#ring-grad)" strokeWidth="10" strokeLinecap="round"
          strokeDasharray={`${(Math.max(0, Math.min(100, value)) / 100) * c} ${c}`} transform="rotate(-90 60 60)"
          style={{ transition: "stroke-dasharray .4s ease" }}
        />
      )}
      <text x="60" y="62" textAnchor="middle" fontSize="30" fontWeight="800" fill="var(--ink)">{value === null ? "–" : Math.round(value)}</text>
      <text x="60" y="80" textAnchor="middle" fontSize="10" fill="var(--muted)">out of 100</text>
    </svg>
  );
}

function LiveSummary({
  result, hasAnswers, domainScored, regional, year, current, go,
}: {
  result: ReturnType<typeof computeAll>;
  hasAnswers: boolean;
  domainScored: (k: string) => boolean;
  regional: Regional;
  year: number | null;
  current: number;
  go: (i: number) => void;
}) {
  const lvl = overallLevel(result.overall);
  return (
    <aside className="lg:sticky lg:top-20 lg:self-start print:hidden">
      <div className="card space-y-5">
        <div className="flex items-center gap-4">
          <ScoreRing value={hasAnswers ? result.overall : null} size={112} label={`Readiness Index ${hasAnswers ? Math.round(result.overall) : "not yet calculated"}`} />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Readiness Index</p>
            <p className="mt-1 font-semibold">{hasAnswers ? <>Level {lvl.level} · {lvl.name}</> : "Answer to see your score"}</p>
            {regional && <p className="mt-1 text-xs text-muted">{year} regional average: <strong className="text-ink">{regional.overall.toFixed(0)}</strong></p>}
          </div>
        </div>
        <ul className="space-y-2.5">
          {DOMAINS.map((d, i) => {
            const v = result.domains[d.key];
            const scored = domainScored(d.key);
            return (
              <li key={d.key}>
                <button type="button" onClick={() => go(i)} className={`w-full rounded-lg px-2 py-1 text-left text-sm transition hover:bg-sunken ${i === current ? "bg-sunken" : ""}`}>
                  <span className="flex justify-between gap-2">
                    <span className={`truncate ${i === current ? "font-semibold" : ""}`}>{d.short}</span>
                    <span className="tabular-nums text-muted">{scored ? v.toFixed(1) : "–"}</span>
                  </span>
                  <span className="relative mt-1.5 block h-1.5 rounded-full bg-sunken">
                    {scored && <span className="block h-1.5 rounded-full bg-brand transition-all" style={{ width: `${(v / 5) * 100}%` }} />}
                    {regional && (
                      <span className="absolute -top-0.5 h-2.5 w-0.5 rounded bg-accent" style={{ left: `${(regional.domains[d.key] / 5) * 100}%` }} title={`Regional average ${regional.domains[d.key].toFixed(1)}`} />
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {regional && <p className="flex items-center gap-2 text-xs text-muted"><span className="inline-block h-2.5 w-0.5 rounded bg-accent" aria-hidden /> Regional average</p>}
        <p className="flex gap-2 rounded-lg bg-sunken p-3 text-xs text-muted">
          <Lock className="h-4 w-4 shrink-0" aria-hidden /> Your answers stay in this browser tab. Nothing is sent or stored.
        </p>
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------- results

function RadarChart({ mine, region, scored }: { mine: Record<string, number>; region?: Record<string, number>; scored: (k: string) => boolean }) {
  const cx = 240, cy = 160, R = 112, n = DOMAINS.length;
  const pt = (i: number, level: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const r = (Math.max(0, level) / 5) * R;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  };
  const poly = (vals: (k: string) => number) => DOMAINS.map((d, i) => pt(i, vals(d.key)).join(",")).join(" ");
  return (
    <svg viewBox="0 0 480 330" className="h-auto w-full max-w-[520px]" role="img" aria-label="Radar chart of your domain levels compared with the regional average">
      {[1, 2, 3, 4, 5].map((l) => (
        <polygon key={l} points={poly(() => l)} fill="none" stroke="var(--line)" strokeWidth={l === 5 ? 1.25 : 1} />
      ))}
      {DOMAINS.map((d, i) => {
        const [x, y] = pt(i, 5);
        const [lx, ly] = pt(i, 6.1);
        return (
          <g key={d.key}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="var(--line)" />
            <text x={lx} y={ly + 4} textAnchor={Math.abs(lx - cx) < 8 ? "middle" : lx > cx ? "start" : "end"} fontSize="11" fontWeight="600" fill="var(--muted)">{d.short}</text>
          </g>
        );
      })}
      {region && <polygon points={poly((k) => region[k] ?? 0)} fill="none" stroke="var(--accent)" strokeWidth="2" strokeDasharray="5 4" />}
      <polygon points={poly((k) => (scored(k) ? mine[k] : 0))} fill="var(--brand)" fillOpacity="0.18" stroke="var(--brand)" strokeWidth="2.25" strokeLinejoin="round" />
      {DOMAINS.map((d, i) => {
        if (!scored(d.key)) return null;
        const [x, y] = pt(i, mine[d.key]);
        return <circle key={d.key} cx={x} cy={y} r="3.5" fill="var(--brand)" />;
      })}
    </svg>
  );
}

function Results({
  result, answers, answered, total, steps, domainScored, regional, year, review, restart,
}: {
  result: ReturnType<typeof computeAll>;
  answers: number;
  answered: number;
  total: number;
  steps: ReturnType<typeof nextSteps>;
  domainScored: (k: string) => boolean;
  regional: Regional;
  year: number | null;
  review: () => void;
  restart: () => void;
}) {
  if (!answers) {
    return (
      <div className="card mx-auto max-w-xl py-12 text-center">
        <Target className="mx-auto h-10 w-10 text-muted" aria-hidden />
        <p className="mt-4 text-lg font-semibold">No answers yet</p>
        <p className="mt-1 text-sm text-muted">Answer at least one question to see your results.</p>
        <button type="button" onClick={review} className="btn-primary mt-6">Start the assessment <ArrowRight className="h-4 w-4" aria-hidden /></button>
      </div>
    );
  }

  const lvl = overallLevel(result.overall);
  const diff = regional ? result.overall - regional.overall : null;
  // Only domains with at least one scored answer can be "weakest".
  const weakest = DOMAINS.filter((d) => domainScored(d.key))
    .map((d) => ({ ...d, level: result.domains[d.key] }))
    .sort((a, b) => a.level - b.level)
    .slice(0, 3);
  const byStage = ROADMAP.map((r) => ({ ...r, items: steps.filter((s) => s.stage.stage === r.stage) }));

  return (
    <div className="space-y-6">
      {/* Headline */}
      <section className="card relative overflow-hidden p-0">
        <div className="grid gap-6 p-6 sm:p-8 md:grid-cols-[auto_1fr] md:items-center">
          <ScoreRing value={result.overall} size={180} label={`Readiness Index ${Math.round(result.overall)} out of 100`} />
          <div>
            <p className="eyebrow">Your Readiness Index</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
              Level {lvl.level}: {lvl.name}
            </h2>
            <p className="mt-2 max-w-xl text-muted">{MATURITY_LEVELS[lvl.level - 1].text}</p>
            <div className="mt-4 flex flex-wrap gap-2 text-sm">
              {regional && diff !== null && (
                <span className={`pill px-3 py-1 text-sm ${diff >= 0 ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`}>
                  {diff >= 0 ? "+" : ""}{diff.toFixed(0)} vs the {year} regional average ({regional.overall.toFixed(0)})
                </span>
              )}
              {answered < total && (
                <span className="pill bg-sunken px-3 py-1 text-sm text-muted">Based on {answers} of {total} questions</span>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-line bg-sunken/50 p-4 print:hidden sm:px-8">
          <button type="button" className="btn-secondary" onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden /> Save as PDF</button>
          <button type="button" className="btn-secondary" onClick={review}><ArrowLeft className="h-4 w-4" aria-hidden /> Review answers</button>
          <button type="button" className="btn-ghost" onClick={restart}><RotateCcw className="h-4 w-4" aria-hidden /> Start again</button>
        </div>
      </section>

      {/* Profile */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card" aria-labelledby="profile-heading">
          <h2 id="profile-heading" className="font-semibold">Your profile across the 7 domains</h2>
          <div className="mt-2 flex justify-center">
            <RadarChart mine={result.domains} region={regional?.domains} scored={domainScored} />
          </div>
          <p className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand" aria-hidden /> You</span>
            {regional && <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 border-t-2 border-dashed border-accent" aria-hidden /> {year} regional average</span>}
          </p>
        </section>
        <section className="card" aria-labelledby="levels-heading">
          <h2 id="levels-heading" className="font-semibold">Domain levels</h2>
          <table className="table mt-3">
            <thead>
              <tr><th scope="col">Domain</th><th scope="col" className="text-right">You</th>{regional && <th scope="col" className="text-right">Region</th>}</tr>
            </thead>
            <tbody>
              {DOMAINS.map((d) => {
                const scored = domainScored(d.key);
                const v = result.domains[d.key];
                const reg = regional?.domains[d.key];
                return (
                  <tr key={d.key}>
                    <th scope="row">
                      {d.name}
                      <span className="mt-1.5 block h-1.5 rounded-full bg-sunken">
                        {scored && <span className="block h-1.5 rounded-full bg-brand" style={{ width: `${(v / 5) * 100}%` }} />}
                      </span>
                    </th>
                    <td className="text-right font-semibold tabular-nums">{scored ? v.toFixed(1) : "–"}</td>
                    {regional && <td className="text-right tabular-nums text-muted">{reg?.toFixed(1)}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-muted">Levels run from 1 (initial) to 5 (optimising). Domains with no answers are not scored.</p>
        </section>
      </div>

      {/* Focus */}
      {weakest.length > 0 && (
        <section aria-labelledby="focus-heading">
          <h2 id="focus-heading" className="h2">Focus first</h2>
          <p className="mt-1 text-sm text-muted">Your three weakest domains, and the change that lifts each one most.</p>
          <ol className="mt-4 grid gap-4 md:grid-cols-3">
            {weakest.map((d, i) => {
              const Icon = ICONS[DOMAINS.findIndex((x) => x.key === d.key)] ?? ShieldCheck;
              return (
                <li key={d.key} className="card flex flex-col">
                  <div className="flex items-center justify-between">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent"><Icon className="h-5 w-5" aria-hidden /></span>
                    <span className="text-xs font-semibold text-muted">Priority {i + 1}</span>
                  </div>
                  <p className="mt-3 font-semibold">{d.name}</p>
                  <p className="text-sm text-muted">Your level: <strong className="text-ink">{d.level.toFixed(1)}</strong> / 5</p>
                  <p className="mt-3 text-sm leading-relaxed">{d.tip}</p>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* Roadmap */}
      {steps.length > 0 && (
        <section aria-labelledby="roadmap-heading" className="print:break-before-page">
          <h2 id="roadmap-heading" className="h2">Your improvement roadmap</h2>
          <p className="mt-1 text-sm text-muted">The next level up for each answer below Level 5, grouped by the phased resilience roadmap.</p>
          <div className="mt-4 grid gap-4 lg:grid-cols-4">
            {byStage.map((s, i) => (
              <div key={s.stage} className="card flex flex-col p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand">Stage {i + 1} · {s.when}</p>
                <p className="mt-1 font-semibold">{s.stage}</p>
                <p className="mt-1 text-xs text-muted">{s.focus}</p>
                {s.items.length === 0 ? (
                  <p className="mt-4 rounded-lg bg-sunken p-3 text-xs text-muted">Nothing at this stage.</p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {s.items.map((it) => (
                      <li key={it.code} className="rounded-lg border border-line p-3 text-sm">
                        <p className="text-xs font-semibold text-muted">
                          {it.code} · {DOMAINS.find((d) => d.key === it.domainKey)?.short} · Level {it.current} → {it.next.level}
                        </p>
                        <p className="mt-1">{it.next.label}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Next */}
      <section className="card flex flex-col gap-4 bg-brand-soft p-6 print:hidden sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold">Make it count in the official benchmark</p>
          <p className="mt-1 text-sm text-muted">NREN staff can join the portal to submit answers with evidence, get reviewed and track progress every year.</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link href="/portal/signup" className="btn-primary">Request portal access</Link>
          <Link href="/tools" className="btn-secondary">Offline toolkit</Link>
        </div>
      </section>
    </div>
  );
}
