"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, LogIn, Menu, X } from "lucide-react";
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
  const [scrolled, setScrolled] = useState(false);
  const [lastPath, setLastPath] = useState(path);
  const active = (href: string) => path === href || path.startsWith(href + "/");

  // Close the mobile menu after navigating (state update during render, no effect needed).
  if (path !== lastPath) {
    setLastPath(path);
    setOpen(false);
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 border-b backdrop-blur transition-[background-color,box-shadow,border-color] ${scrolled || open ? "border-line bg-paper/90 shadow-card" : "border-transparent bg-paper/70"}`}
    >
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Logo />

        <nav aria-label="Main" className="hidden h-full lg:block">
          <ul className="flex h-full items-center gap-0.5 text-sm">
            {NAV.map((n) => {
              const on = active(n.href);
              return (
                <li key={n.href} className="relative flex h-full items-center">
                  <Link
                    href={n.href}
                    aria-current={on ? "page" : undefined}
                    className={`whitespace-nowrap rounded-lg px-2.5 py-2 font-medium transition ${on ? "text-brand" : "text-muted hover:bg-sunken hover:text-ink"}`}
                  >
                    {n.label}
                  </Link>
                  {on && <span aria-hidden className="absolute inset-x-2.5 -bottom-px h-0.5 rounded-full bg-gradient-to-r from-brand to-brand-2" />}
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/portal/login" className="btn-ghost hidden whitespace-nowrap 2xl:inline-flex">
            <LogIn className="h-4 w-4" aria-hidden /> Sign in
          </Link>
          <Link href="/portal" className="btn-primary hidden whitespace-nowrap sm:inline-flex">
            NREN Portal <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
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
          <ul className="container-page grid gap-1 py-3">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={active(n.href) ? "page" : undefined}
                  className={`flex items-center justify-between rounded-lg px-3 py-3 font-medium ${active(n.href) ? "bg-brand-soft text-brand" : "text-ink hover:bg-sunken"}`}
                >
                  {n.label}
                  <ArrowRight className="h-4 w-4 opacity-40" aria-hidden />
                </Link>
              </li>
            ))}
            <li className="mt-2 grid grid-cols-2 gap-2 border-t border-line pt-4">
              <Link href="/portal/login" className="btn-secondary">Sign in</Link>
              <Link href="/portal" className="btn-primary">NREN Portal</Link>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
