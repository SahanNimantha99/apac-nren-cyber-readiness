import type { PublicAccount } from "@/lib/public-navigation";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUp } from "lucide-react";
import { LogoMark } from "./Logo";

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

export function SiteFooter({ account }: { account: PublicAccount }) {
  return (
    <footer className="mt-20 bg-footer text-footer-ink">
      {/* Call to action */}
      <div className="relative isolate overflow-hidden border-b border-footer-line">
        <Image src="/images/site/banner-hacker.webp" alt="" fill sizes="100vw" className="-z-20 object-cover object-center opacity-80" />
        <div className="photo-overlay absolute inset-0 -z-10" aria-hidden />
        <div className="container-page flex flex-col gap-6 py-12 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl">
            <p className="text-xl font-bold tracking-tight sm:text-2xl">How ready is your NREN?</p>
            <p className="mt-2 text-sm text-footer-muted">
              Take the free self-assessment in about 15 minutes, or join the portal to be part of the yearly benchmark.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/self-assessment" className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition hover:opacity-90">
              Start the self-assessment <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link href="/portal/signup" className="inline-flex items-center gap-2 rounded-lg border border-footer-line px-4 py-2 text-sm font-semibold text-footer-ink transition hover:bg-white/5">
              Request portal access
            </Link>
          </div>
        </div>
      </div>

      {/* Links */}
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="max-w-sm">
          <Link href="/" className="flex items-center gap-2.5 font-bold">
            <span className="rounded-xl bg-white/10 p-1"><LogoMark className="h-8 w-8" /></span>
            <span className="leading-tight">
              APAC NREN
              <span className="block text-xs font-medium text-footer-muted">Cyber Readiness Benchmark</span>
            </span>
          </Link>
          <p className="mt-5 text-sm leading-relaxed text-footer-muted">
            Measuring and improving the cybersecurity readiness of Asia-Pacific research and education networks.
          </p>
          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-footer-muted">Supported by</p>
          <ul className="mt-2 flex flex-wrap gap-2 text-xs">
            <li className="rounded-md border border-footer-line px-2.5 py-1">APNIC Foundation</li>
          </ul>
        </div>
        {COLUMNS.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <p className="text-sm font-semibold">{c.title}</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {c.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href === "/portal/login" && account ? account.href : l.href} className="text-footer-muted transition hover:text-footer-ink">{l.href === "/portal/login" && account ? account.label : l.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      {/* Legal */}
      <div className="border-t border-footer-line">
        <div className="container-page flex flex-col gap-3 py-5 text-xs text-footer-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} APAC NREN Cybersecurity Readiness Benchmark. Content licensed CC BY 4.0; <a href="https://github.com/SahanNimantha99/apac-nren-cyber-readiness" className="underline hover:text-footer-ink">website source code</a> is open source.</p>
          <Link href="/privacy" className="hover:underline">Tool access privacy</Link>
          <a href="#main" className="inline-flex items-center gap-1.5 font-medium hover:text-footer-ink">
            Back to top <ArrowUp className="h-3.5 w-3.5" aria-hidden />
          </a>
        </div>
      </div>
    </footer>
  );
}
