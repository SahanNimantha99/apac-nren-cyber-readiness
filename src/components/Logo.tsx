import Link from "next/link";

/** Shield mark with a network node, used in the header, portal and sign-in pages. */
export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <defs>
        <linearGradient id="lg-shield" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--brand)" />
          <stop offset="1" stopColor="var(--brand-2)" />
        </linearGradient>
      </defs>
      <path d="M20 3 6 8.5v10.2C6 27.6 12 34.6 20 37c8-2.4 14-9.4 14-18.3V8.5L20 3Z" fill="url(#lg-shield)" />
      <g stroke="var(--brand-ink)" strokeWidth="1.8" strokeLinecap="round" fill="none" opacity="0.95">
        <path d="M14 23.5 20 14l6 9.5M14 23.5h12" />
      </g>
      <g fill="var(--brand-ink)">
        <circle cx="20" cy="14" r="2.6" />
        <circle cx="14" cy="23.5" r="2.6" />
        <circle cx="26" cy="23.5" r="2.6" />
      </g>
    </svg>
  );
}

export function Logo({ href = "/", subtitle = "Cyber Readiness Benchmark" }: { href?: string; subtitle?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 font-bold text-ink">
      <LogoMark />
      <span className="leading-tight">
        APAC NREN
        <span className="block text-xs font-medium text-muted">{subtitle}</span>
      </span>
    </Link>
  );
}
