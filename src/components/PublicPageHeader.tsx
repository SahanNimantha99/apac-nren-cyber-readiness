import type { ReactNode } from "react";

/** Title band at the top of every public page: label, heading, intro and optional actions. */
export function PublicPageHeader({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow?: string;
  title: ReactNode;
  intro?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="hero-bg relative overflow-hidden border-b border-line">
      <div className="grid-pattern absolute inset-0 opacity-70" aria-hidden />
      <div className="container-page relative py-12 sm:py-16">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="h1 mt-2 max-w-4xl">{title}</h1>
        {intro && <div className="lead mt-4 max-w-3xl">{intro}</div>}
        {children && <div className="mt-6 flex flex-wrap items-end gap-3">{children}</div>}
      </div>
    </section>
  );
}
