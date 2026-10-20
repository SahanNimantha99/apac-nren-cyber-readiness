import Link from "next/link";
import { Logo } from "./Logo";

const COLUMNS = [
  {
    title: "Benchmark",
    links: [
      { href: "/results", label: "Benchmark results" },
      { href: "/results/trends", label: "Trends" },
      { href: "/framework", label: "Framework and method" },
      { href: "/self-assessment", label: "Free self-assessment" },
    ],
  },
  {
    title: "Resources",
    links: [
      { href: "/tools", label: "Tools and resources" },
      { href: "/news", label: "News" },
      { href: "/about", label: "About the project" },
      { href: "/contact", label: "Contact" },
    ],
  },
  {
    title: "For NRENs",
    links: [
      { href: "/portal/login", label: "Sign in to the portal" },
      { href: "/portal/signup", label: "Request portal access" },
      { href: "/guide", label: "How the portal works" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-line bg-paper">
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-4 text-sm text-muted">
            An ISIF Asia Fellowship project supported by the APNIC Foundation, measuring and improving the cybersecurity
            readiness of Asia-Pacific research and education networks.
          </p>
        </div>
        {COLUMNS.map((c) => (
          <div key={c.title}>
            <p className="text-sm font-semibold text-ink">{c.title}</p>
            <ul className="mt-3 space-y-2 text-sm">
              {c.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-muted transition hover:text-brand">{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <p className="container-page py-5 text-xs text-muted">
          Website source code is open source. Content licensed CC BY 4.0 unless stated otherwise.
        </p>
      </div>
    </footer>
  );
}
