import Link from "next/link";

/** Shield with a padlock and keyhole: the site's mark (header, portal, sign-in, footer, favicon). */
export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <defs>
        <linearGradient id="lg-shield" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--brand)" />
          <stop offset="1" stopColor="var(--brand-2)" />
        </linearGradient>
      </defs>
      <path d="M20 2.5 5.5 8v10.4c0 9 6.1 16.2 14.5 19.1 8.4-2.9 14.5-10.1 14.5-19.1V8L20 2.5Z" fill="url(#lg-shield)" />
      <path d="M20 5.6 8.4 10v8.4c0 7.3 4.8 13.2 11.6 15.8 6.8-2.6 11.6-8.5 11.6-15.8V10L20 5.6Z" fill="none" stroke="var(--brand-ink)" strokeOpacity="0.28" strokeWidth="0.9" />
      {/* padlock */}
      <path d="M15.6 18.2v-2.6a4.4 4.4 0 0 1 8.8 0v2.6" fill="none" stroke="var(--brand-ink)" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="13.2" y="17.8" width="13.6" height="10.6" rx="2.4" fill="var(--brand-ink)" />
      <circle cx="20" cy="22.2" r="1.7" fill="url(#lg-shield)" />
      <path d="M19.2 23.2h1.6l.5 2.9h-2.6z" fill="url(#lg-shield)" />
    </svg>
  );
}

export function Logo({ href = "/", subtitle = "Cyber Readiness Benchmark" }: { href?: string; subtitle?: string }) {
  return (
    <Link href={href} className="flex shrink-0 items-center gap-2.5 whitespace-nowrap font-bold text-ink">
      <LogoMark />
      <span className="leading-tight">
        APAC NREN
        <span className="block text-xs font-medium text-muted">{subtitle}</span>
      </span>
    </Link>
  );
}
