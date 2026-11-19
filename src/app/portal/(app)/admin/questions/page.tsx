import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { db } from "@/lib/db";
import type { Option } from "@/lib/framework-data";
import { saveQuestion } from "../../../actions/admin";
import { HelpTip } from "@/components/help";

export const metadata = { title: "Question bank" };

export default async function Questions({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const years = (await db.question.findMany({ distinct: ["year"], select: { year: true }, orderBy: { year: "desc" } })).map((y) => y.year);
  const year = Number((await searchParams).year) || years[0];
  const questions = await db.question.findMany({ where: { year }, include: { domain: true }, orderBy: [{ domain: { order: "asc" } }, { order: "asc" }] });

  return (
    <div className="space-y-6">
      <h1 className="h1">Question bank</h1>
      <HelpTip topic="admin-questions" />
      <p className="max-w-3xl text-sm text-muted">
        Each year has its own copy of the questions, so past answers keep their original wording. New rounds use the final workbook questions and options. Only help text can be edited here; use the workbook upgrade to convert an older question set.
      </p>
      <nav className="flex gap-2" aria-label="Year">
        {years.map((y) => (
          <Link key={y} href={`?year=${y}`} className={`pill ${y === year ? "bg-brand text-brand-ink" : "bg-sunken"}`}>{y}</Link>
        ))}
      </nav>
      <ul className="space-y-3">
        {questions.map((q) => {
          const opts: Option[] = JSON.parse(q.options);
          return (
            <li key={q.id}>
              <details className="card">
                <summary className="cursor-pointer">
                  <span className="mr-2 text-xs font-semibold text-muted">{q.code}</span>
                  <span className="text-sm text-muted">{q.domain.name} · </span>
                  {q.text}
                  {q.checkKey && <span className="pill ml-2 bg-brand-soft text-brand">{q.checkKey}</span>}
                </summary>
                <div className="mt-4">
                  <ActionForm action={saveQuestion} submitLabel={`Save ${q.code} (${q.year})`} className="space-y-3">
                    <input type="hidden" name="id" value={q.id} />
                    <div><label className="label">Question</label><textarea name="text" readOnly defaultValue={q.text} rows={2} className="input" /></div>
                    <div><label className="label">Help text</label><input name="help" defaultValue={q.help ?? ""} className="input" /></div>
                    <div className="grid gap-2 sm:grid-cols-5">
                      {[1, 2, 3, 4, 5].map((l) => (
                        <div key={l}>
                          <label className="label">Level {l}</label>
                          <textarea name={`opt_${l}`} readOnly rows={3} defaultValue={opts.find((o) => o.level === l)?.label} className="input text-xs" />
                        </div>
                      ))}
                    </div>
                    <label className="flex gap-2 text-sm"><input type="checkbox" name="force" /> Edit anyway if this year&apos;s round is already open</label>
                  </ActionForm>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
