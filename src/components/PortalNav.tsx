"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2, CalendarRange, ChartColumn, CircleHelp, ClipboardList, Eye, History, Inbox, LayoutDashboard,
  Lightbulb, ListChecks, Menu, Newspaper, Radar, ScrollText, SlidersHorizontal, UserCog, Users, X,
} from "lucide-react";
import { useState } from "react";

const ICONS = {
  dashboard: LayoutDashboard, assessment: ClipboardList, recommendations: Lightbulb, history: History,
  team: Users, consent: Eye, help: CircleHelp, users: UserCog, nrens: Building2, rounds: CalendarRange,
  review: Inbox, checks: Radar, questions: ListChecks, content: Newspaper, settings: SlidersHorizontal,
  reports: ChartColumn, audit: ScrollText,
};

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; badge?: number };
export type NavGroup = { title: string; items: NavItem[] };

function isActive(path: string, href: string) {
  // "/portal" and "/portal/admin" are section roots: match them exactly.
  if (href === "/portal" || href === "/portal/admin") return path === href;
  return path === href || path.startsWith(href + "/");
}

function Links({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{g.title}</p>
          <ul className="mt-2 space-y-0.5">
            {g.items.map((n) => {
              const Icon = ICONS[n.icon];
              const active = isActive(path, n.href);
              return (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${active ? "bg-brand-soft text-brand" : "text-muted hover:bg-sunken hover:text-ink"}`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="flex-1">{n.label}</span>
                    {!!n.badge && (
                      <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-accent-ink">{n.badge}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Sidebar on wide screens; a slide-down menu on phones. */
export function PortalNav({ groups }: { groups: NavGroup[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-paper text-ink md:hidden"
        aria-expanded={open}
        aria-controls="portal-nav-mobile"
        aria-label={open ? "Close portal menu" : "Open portal menu"}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <X className="h-4 w-4" aria-hidden /> : <Menu className="h-4 w-4" aria-hidden />}
      </button>
      {open && (
        <nav id="portal-nav-mobile" aria-label="Portal" className="fixed inset-x-0 top-16 z-30 max-h-[calc(100vh-4rem)] overflow-y-auto border-b border-line bg-paper p-4 shadow-float md:hidden">
          <Links groups={groups} onNavigate={() => setOpen(false)} />
        </nav>
      )}
    </>
  );
}

export function PortalSidebar({ groups }: { groups: NavGroup[] }) {
  return (
    <nav aria-label="Portal" className="sticky top-16 hidden h-[calc(100vh-4rem)] w-64 shrink-0 overflow-y-auto border-r border-line bg-paper px-3 py-6 md:block print:hidden">
      <Links groups={groups} />
    </nav>
  );
}
