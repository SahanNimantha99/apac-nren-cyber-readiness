"use client";

import { useActionState, useMemo, useState } from "react";
import { saveAssessment } from "@/app/portal/actions/assessment";
import type { Option } from "@/lib/framework-data";
import { computeAll, overallLevel, type Aggregation } from "@/lib/scoring-core";

export type FormQuestion = {
  code: string;
  domainKey: string;
  text: string;
  help: string | null;
  checkKey: string | null;
  options: Option[];
  lastLevel: number | null;
  lastVerified: boolean;
  level: number | null;
  note: string;
  link: string;
  fileName: string | null;
  answerId: string | null;
};

export function AssessmentForm(props: {
  questions: FormQuestion[];
  domains: { key: string; name: string }[];
  weights: Record<string, number>;
  aggregation: Aggregation;
  lastDomains: Record<string, number> | null;
  lastOverall: number | null;
  lastYear: number | null;
  locked: boolean;
  isApprover: boolean;
}) {
  const { questions, domains, weights, aggregation, lastDomains, lastOverall, lastYear, locked, isApprover } = props;
  const [state, action, pending] = useActionState(saveAssessment, undefined);
  const [levels, setLevels] = useState<Record<string, number | null>>(
    Object.fromEntries(questions.map((q) => [q.code, q.level])),
  );

  const estimate = useMemo(
    () =>
      computeAll(
        Object.entries(levels).filter(([, l]) => l).map(([questionCode, level]) => ({ questionCode, level: level! })),
        weights,
        aggregation,
      ),
    [levels, weights, aggregation],
  );
  const answered = Object.values(levels).filter(Boolean).length;
  const improved = questions.filter((q) => q.lastLevel !== null && (levels[q.code] ?? 0) > q.lastLevel).length;

  return (
    <form action={action} className="mt-6 grid gap-6 xl:grid-cols-[1fr_300px]">
      <div className="space-y-8">
        {domains.map((d) => (
          <fieldset key={d.key} className="card" disabled={locked}>
            <legend className="px-1 text-lg font-semibold">{d.name}</legend>
            <ol className="mt-2 space-y-6">
              {questions.filter((q) => q.domainKey === d.key).map((q) => {
                const lvl = levels[q.code];
                const isUp = q.lastLevel !== null && lvl !== null && lvl > q.lastLevel;
                const isDown = q.lastLevel !== null && lvl !== null && lvl < q.lastLevel;
                return (
                  <li key={q.code} className="border-t border-line pt-5 first:border-t-0 first:pt-0">
                    <p className="font-medium">
                      <span className="mr-2 text-xs font-semibold text-muted">{q.code}</span>
                      {q.text}
                      {q.checkKey && <span className="pill ml-2 bg-brand-soft text-brand">Publicly verifiable</span>}
                    </p>
                    {q.help && <p className="mt-1 text-sm text-muted">{q.help}</p>}
                    {q.lastLevel !== null && (
                      <p className="mt-1 text-xs text-muted">
                        Last year: level {q.lastLevel} – {q.options.find((o) => o.level === q.lastLevel)?.label}
                        {q.lastVerified && " ✓ verified"}
                      </p>
                    )}
                    <div className="mt-3 grid gap-2 sm:grid-cols-5">
                      {q.options.map((o) => (
                        <label
                          key={o.level}
                          className={`flex cursor-pointer flex-col rounded-md border p-2 text-xs has-[:checked]:border-brand has-[:checked]:bg-brand-soft ${o.level === q.lastLevel ? "border-dashed border-ink/40" : "border-line"}`}
                        >
                          <span className="flex items-center gap-1.5 font-semibold">
                            <input
                              type="radio"
                              name={`level_${q.code}`}
                              value={o.level}
                              checked={lvl === o.level}
                              onChange={() => setLevels((s) => ({ ...s, [q.code]: o.level }))}
                            />
                            Level {o.level}
                          </span>
                          <span className="mt-1 text-muted">{o.label}</span>
                        </label>
                      ))}
                    </div>
                    {isUp && <p className="mt-2 text-sm font-semibold text-ok">▲ Improvement: please add evidence below.</p>}
                    {isDown && <p className="mt-2 text-sm font-semibold text-bad">▼ Lower than last year: a short note helps the reviewer.</p>}
                    <details className="mt-3" open={isUp || isDown || !!q.note || !!q.link || !!q.fileName}>
                      <summary className="cursor-pointer text-sm text-brand">Evidence {q.note || q.link || q.fileName ? "(added)" : "(optional unless improved)"}</summary>
                      <div className="mt-2 grid gap-3 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <label className="label" htmlFor={`note_${q.code}`}>Short note</label>
                          <textarea id={`note_${q.code}`} name={`note_${q.code}`} rows={2} defaultValue={q.note} className="input" />
                        </div>
                        <div>
                          <label className="label" htmlFor={`link_${q.code}`}>Public link</label>
                          <input id={`link_${q.code}`} name={`link_${q.code}`} type="url" placeholder="https://" defaultValue={q.link} className="input" />
                        </div>
                        <div>
                          <label className="label" htmlFor={`file_${q.code}`}>Upload document</label>
                          <input id={`file_${q.code}`} name={`file_${q.code}`} type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.docx,.xlsx,.csv" className="block w-full text-sm" />
                          {q.fileName && q.answerId && (
                            <a href={`/portal/evidence/${q.answerId}`} className="mt-1 block text-xs text-brand hover:underline">
                              Current file: {q.fileName}
                            </a>
                          )}
                        </div>
                      </div>
                    </details>
                  </li>
                );
              })}
            </ol>
          </fieldset>
        ))}
      </div>

      <aside className="xl:sticky xl:top-4 xl:self-start">
        <div className="card space-y-4">
          <div>
            <p className="text-sm font-semibold text-muted">Live preview</p>
            <p className="text-4xl font-bold tabular-nums text-brand">
              {estimate.overall?.toFixed(0) ?? "n/a"}<span className="text-lg text-muted">/100</span>
            </p>
            <p className="text-sm">{estimate.overall === null ? "Answer at least one question in every domain." : `Level ${overallLevel(estimate.overall).level}: ${overallLevel(estimate.overall).name}`}</p>
            {lastOverall !== null && estimate.overall !== null && (
              <p className="text-sm text-muted">
                {lastYear}: {lastOverall.toFixed(0)} ({estimate.overall - lastOverall >= 0 ? "+" : ""}{(estimate.overall - lastOverall).toFixed(1)})
              </p>
            )}
            <p className="mt-2 rounded bg-warn-soft px-2 py-1 text-xs font-semibold text-warn">Estimate, pending review</p>
          </div>
          <ul className="space-y-1 text-sm">
            {domains.map((d) => (
              <li key={d.key} className="flex justify-between gap-2">
                <span className="truncate">{d.name}</span>
                <span className="tabular-nums">
                  {estimate.domains[d.key]?.toFixed(1) ?? "—"}
                  {estimate.domains[d.key] !== undefined && lastDomains && lastDomains[d.key] !== undefined && estimate.domains[d.key] !== lastDomains[d.key] && (
                    <span className={estimate.domains[d.key] > lastDomains[d.key] ? "text-ok" : "text-bad"}>
                      {" "}{estimate.domains[d.key] > lastDomains[d.key] ? "▲" : "▼"}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">{answered}/{questions.length} answered · {improved} improvement(s)</p>

          {state?.error && <p role="alert" className="rounded bg-bad-soft p-2 text-sm text-bad">{state.error}</p>}
          {state?.ok && <p role="status" className="rounded bg-ok-soft p-2 text-sm text-ok">{state.ok}</p>}

          {locked ? (
            <p className="text-sm text-muted">This submission is locked while under review or after approval.</p>
          ) : (
            <div className="space-y-2">
              <button name="intent" value="draft" className="btn-secondary w-full" disabled={pending}>Save draft</button>
              {isApprover ? (
                <button
                  name="intent"
                  value="submit"
                  className="btn-primary w-full"
                  disabled={pending}
                  onClick={(e) => {
                    if (!confirm("Submit this update to the project team on behalf of your NREN? It will be locked during review.")) e.preventDefault();
                  }}
                >
                  Approve &amp; submit to project team
                </button>
              ) : (
                <button name="intent" value="ready" className="btn-primary w-full" disabled={pending}>Save &amp; send to approver</button>
              )}
            </div>
          )}
        </div>
      </aside>
    </form>
  );
}
