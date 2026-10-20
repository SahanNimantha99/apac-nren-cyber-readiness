import Link from "next/link";
import { ArrowRight, ChevronDown, Info } from "lucide-react";
import { HELP_TIPS, type Guide } from "@/lib/help-content";

/** Collapsible "How this works" box shown at the top of a page. */
export function HelpTip({ topic, open = false }: { topic: keyof typeof HELP_TIPS; open?: boolean }) {
  const tip = HELP_TIPS[topic];
  if (!tip) return null;
  return (
    <details className="group rounded-xl border border-brand/25 bg-brand-soft/70 px-4 py-3 text-sm print:hidden" open={open}>
      <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold text-brand [&::-webkit-details-marker]:hidden">
        <Info className="h-4 w-4 shrink-0" aria-hidden />
        <span className="flex-1">{tip.title}</span>
        <ChevronDown className="h-4 w-4 shrink-0 transition group-open:rotate-180" aria-hidden />
      </summary>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        {tip.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <Link href={`/portal/help?guide=${tip.guide.id}#${tip.guide.section}`} className="mt-2 inline-flex items-center gap-1 font-semibold text-brand hover:underline">
        Read the full guide <ArrowRight className="h-3.5 w-3.5" aria-hidden />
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
              <div className="mt-4 rounded-lg bg-sunken p-3 text-sm">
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
