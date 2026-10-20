import Link from "next/link";
import { HELP_TIPS, type Guide } from "@/lib/help-content";

/** Collapsible "How this works" box shown at the top of a page. */
export function HelpTip({ topic, open = false }: { topic: keyof typeof HELP_TIPS; open?: boolean }) {
  const tip = HELP_TIPS[topic];
  if (!tip) return null;
  return (
    <details className="rounded-lg border border-brand/30 bg-brand-soft px-4 py-3 text-sm print:hidden" open={open}>
      <summary className="cursor-pointer font-semibold text-brand">ⓘ {tip.title}</summary>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        {tip.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <Link href={`/portal/help?guide=${tip.guide.id}#${tip.guide.section}`} className="mt-2 inline-block font-semibold text-brand hover:underline">
        Read the full guide →
      </Link>
    </details>
  );
}

/** A full guide with a table of contents. Used in the portal and on the public /guide page. */
export function GuideView({ guide }: { guide: Guide }) {
  return (
    <article className="grid gap-8 lg:grid-cols-[220px_1fr]">
      <nav aria-label={`${guide.title} contents`} className="lg:sticky lg:top-4 lg:self-start print:hidden">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Contents</p>
        <ul className="mt-2 space-y-1 text-sm">
          {guide.sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="text-brand hover:underline">{s.title}</a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="max-w-3xl space-y-6">
        <p className="lead">{guide.intro}</p>
        {guide.sections.map((s) => (
          <section key={s.id} id={s.id} className="card scroll-mt-4">
            <h2 className="h2">{s.title}</h2>
            {s.intro && <p className="mt-2 text-muted">{s.intro}</p>}
            {s.steps && (
              <ol className="mt-3 list-decimal space-y-2 pl-5">
                {s.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            )}
            {s.tips && (
              <div className="mt-4 rounded-md bg-wash p-3 text-sm">
                <p className="font-semibold">Good to know</p>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {s.tips.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            )}
            {s.link && (
              <Link href={s.link.href} className="mt-4 inline-block text-sm font-semibold text-brand hover:underline print:hidden">
                {s.link.label} →
              </Link>
            )}
          </section>
        ))}
      </div>
    </article>
  );
}
