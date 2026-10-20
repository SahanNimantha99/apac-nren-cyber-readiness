"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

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
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const active = (href: string) => path === href || path.startsWith(href + "/");

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur supports-[backdrop-filter]:bg-paper/70">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Logo />
        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-1 text-sm">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={active(n.href) ? "page" : undefined}
                  className={`rounded-lg px-3 py-2 font-medium transition ${active(n.href) ? "bg-brand-soft text-brand" : "text-muted hover:bg-sunken hover:text-ink"}`}
                >
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/portal" className="btn-primary hidden sm:inline-flex">NREN Portal</Link>
          <button
            type="button"
            className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-paper text-ink lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X className="h-4 w-4" aria-hidden /> : <Menu className="h-4 w-4" aria-hidden />}
          </button>
        </div>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Main" className="border-t border-line bg-paper lg:hidden">
          <ul className="container-page grid gap-1 py-3 text-sm">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={active(n.href) ? "page" : undefined}
                  className={`block rounded-lg px-3 py-2.5 font-medium ${active(n.href) ? "bg-brand-soft text-brand" : "text-ink hover:bg-sunken"}`}
                >
                  {n.label}
                </Link>
              </li>
            ))}
            <li className="pt-2 sm:hidden">
              <Link href="/portal" className="btn-primary w-full">NREN Portal</Link>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
