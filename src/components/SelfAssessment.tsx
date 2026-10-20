"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Option } from "@/lib/framework-data";
import { computeAll, nextSteps, overallLevel, type Aggregation } from "@/lib/scoring-core";

type Q = { code: string; domainKey: string; text: string; help: string | null; options: Option[] };

/** Public self-assessment. Runs entirely in the browser; answers are never sent anywhere. */
export function SelfAssessment({
  questions,
  domains,
  weights,
  aggregation,
  regional,
  year,
}: {
  questions: Q[];
  domains: { key: string; name: string }[];
  weights: Record<string, number>;
  aggregation: Aggregation;
  regional: { overall: number; domains: Record<string, number> } | null;
  year: number | null;
}) {
  const [levels, setLevels] = useState<Record<string, number>>({});
  const answers = Object.entries(levels).filter(([, l]) => l > 0).map(([questionCode, level]) => ({ questionCode, level }));
  const answered = Object.keys(levels).length;
  const done = answered === questions.length;
  const result = useMemo(() => computeAll(answers, weights, aggregation), [answers, weights, aggregation]);
  const steps = useMemo(() => nextSteps(answers, questions), [answers, questions]);
  const lvl = overallLevel(result.overall);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        {domains.map((d, di) => (
          <fieldset key={d.key} className="card">
            <legend className="px-1 text-lg font-semibold">{di + 1}. {d.name}</legend>
            <ol className="mt-2 space-y-6">
              {questions.filter((q) => q.domainKey === d.key).map((q) => (
                <li key={q.code} className="border-t border-line pt-5 first:border-t-0 first:pt-0">
                  <p className="font-medium"><span className="mr-2 text-xs font-semibold text-muted">{q.code}</span>{q.text}</p>
                  {q.help && <p className="mt-1 text-xs text-muted">{q.help}</p>}
                  <div className="mt-3 space-y-2">
                    {q.options.map((o) => (
                      <label key={o.level} className="flex cursor-pointer gap-3 rounded-md border border-line p-2.5 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                        <input type="radio" name={q.code} checked={levels[q.code] === o.level} onChange={() => setLevels((s) => ({ ...s, [q.code]: o.level }))} className="mt-0.5" />
                        <span>{o.label}</span>
                      </label>
                    ))}
                    <label className="flex cursor-pointer gap-3 rounded-md p-2.5 text-sm text-muted has-[:checked]:bg-sunken">
                      <input type="radio" name={q.code} checked={levels[q.code] === 0} onChange={() => setLevels((s) => ({ ...s, [q.code]: 0 }))} className="mt-0.5" />
                      <span>Don&apos;t know (left out of the score)</span>
                    </label>
                  </div>
                </li>
              ))}
            </ol>
          </fieldset>
        ))}

        {done && steps.length > 0 && (
          <section className="card print:break-before-page">
            <h2 className="h2">Your next steps</h2>
            <p className="mt-1 text-sm text-muted">The next level up for each answer, weakest first, grouped by the phased resilience roadmap.</p>
            <ol className="mt-4 space-y-3">
              {steps.slice(0, 8).map((s) => (
                <li key={s.code} className="rounded-md border border-line p-3">
                  <p className="text-xs font-semibold text-brand">{s.stage.stage} · {s.stage.when} · {domains.find((d) => d.key === s.domainKey)?.name}</p>
                  <p className="mt-1 text-sm text-muted">{s.code} {s.question}</p>
                  <p className="mt-1"><strong>Level {s.current} → {s.next.level}:</strong> {s.next.label}</p>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>

      <aside className="lg:sticky lg:top-4 lg:self-start">
        <div className="card space-y-4">
          <div>
            <p className="text-sm font-semibold text-muted">Your Readiness Index</p>
            <p className="text-5xl font-bold tabular-nums text-brand">
              {answers.length ? result.overall.toFixed(0) : "–"}<span className="text-xl text-muted">/100</span>
            </p>
            {answers.length > 0 && <p className="text-sm">Level {lvl.level}: {lvl.name}</p>}
            {regional && <p className="mt-1 text-sm text-muted">{year} regional average: {regional.overall.toFixed(0)}/100</p>}
          </div>
          <ul className="space-y-2 text-sm">
            {domains.map((d) => {
              const v = result.domains[d.key];
              const hasAny = questions.some((q) => q.domainKey === d.key && levels[q.code] > 0);
              return (
                <li key={d.key}>
                  <div className="flex justify-between gap-2">
                    <span className="truncate">{d.name}</span>
                    <span className="tabular-nums">{hasAny ? v.toFixed(1) : "–"}</span>
                  </div>
                  <div className="relative mt-1 h-2 rounded-full bg-sunken">
                    {hasAny && <div className="h-2 rounded-full bg-brand" style={{ width: `${(v / 5) * 100}%` }} />}
                    {regional && (
                      <div className="absolute -top-0.5 h-3 w-0.5 bg-accent" style={{ left: `${(regional.domains[d.key] / 5) * 100}%` }} title={`Regional average ${regional.domains[d.key].toFixed(1)}`} />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {regional && <p className="text-xs text-muted"><span className="inline-block h-2 w-0.5 bg-accent align-middle" /> marks the regional average</p>}
          <p className="text-xs text-muted">{answered}/{questions.length} answered{!done && " · answer all questions to see your next steps"}</p>
          <p className="rounded bg-sunken p-2 text-xs text-muted">Private: your answers stay in this browser tab and are never sent or stored.</p>
          <div className="flex flex-wrap gap-2 print:hidden">
            <button type="button" className="btn-secondary" onClick={() => window.print()} disabled={!answers.length}>Save as PDF</button>
            <button type="button" className="btn-secondary" onClick={() => setLevels({})} disabled={!answered}>Start again</button>
          </div>
          <div className="border-t border-line pt-3 text-sm">
            <p>Want this to count in the official benchmark and track progress each year?</p>
            <Link href="/portal/signup" className="mt-2 inline-block font-semibold text-brand hover:underline">Request NREN portal access →</Link>
          </div>
        </div>
      </aside>
    </div>
  );
}
