import Link from "next/link";

const NAV = [
  { href: "/about", label: "About" },
  { href: "/framework", label: "Framework" },
  { href: "/results", label: "Results" },
  { href: "/self-assessment", label: "Self-assessment" },
  { href: "/tools", label: "Tools" },
  { href: "/news", label: "News" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-paper">
      <div className="container-page flex flex-wrap items-center justify-between gap-3 py-3">
        <Link href="/" className="flex items-center gap-2 font-bold text-ink">
          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-md bg-brand text-sm text-brand-ink">
            CR
          </span>
          <span className="leading-tight">
            APAC NREN
            <span className="block text-xs font-medium text-muted">Cyber Readiness Benchmark</span>
          </span>
        </Link>
        <nav aria-label="Main" className="order-3 w-full overflow-x-auto sm:order-none sm:w-auto">
          <ul className="flex gap-1 text-sm">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="block whitespace-nowrap rounded-md px-3 py-2 text-ink hover:bg-wash">
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Link href="/portal" className="btn-primary">
          NREN Portal
        </Link>
      </div>
    </header>
  );
}
