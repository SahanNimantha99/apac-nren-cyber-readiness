import Link from "next/link";
import { requireUser } from "@/lib/session";
import { logout } from "../actions/auth";

export const dynamic = "force-dynamic";

const NREN_NAV = [
  { href: "/portal", label: "Dashboard" },
  { href: "/portal/assessment", label: "Annual assessment" },
  { href: "/portal/recommendations", label: "Recommendations" },
  { href: "/portal/history", label: "History" },
];
const APPROVER_NAV = [
  { href: "/portal/team", label: "Team" },
  { href: "/portal/consent", label: "Publication consent" },
];
const ADMIN_NAV = [
  { href: "/portal/admin", label: "Overview" },
  { href: "/portal/admin/users", label: "Sign-ups & users" },
  { href: "/portal/admin/nrens", label: "NRENs" },
  { href: "/portal/admin/rounds", label: "Rounds & publishing" },
  { href: "/portal/admin/review", label: "Review queue" },
  { href: "/portal/admin/checks", label: "Technical checks" },
  { href: "/portal/admin/questions", label: "Question bank" },
  { href: "/portal/admin/content", label: "Content & tools" },
  { href: "/portal/admin/settings", label: "Scoring settings" },
  { href: "/portal/admin/reports", label: "Reports" },
  { href: "/portal/admin/audit", label: "Audit log" },
];

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const roleNav = user.role === "ADMIN" ? ADMIN_NAV : user.role === "APPROVER" ? [...NREN_NAV, ...APPROVER_NAV] : NREN_NAV;
  const nav = [...roleNav, { href: "/portal/help", label: "ⓘ Help & guide" }];

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-line bg-ink text-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/portal" className="flex items-center gap-2 font-bold">
            <span aria-hidden className="grid h-7 w-7 place-items-center rounded bg-brand text-xs">CR</span>
            NREN Portal
            {user.nren && <span className="font-normal text-white/70">· {user.nren.name}</span>}
            {user.role === "ADMIN" && <span className="pill bg-accent text-white">Project admin</span>}
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-white/80 sm:inline">
              {user.name} ({user.role.toLowerCase()})
            </span>
            <Link href="/" className="text-white/80 hover:text-white">Public site</Link>
            <form action={logout}>
              <button className="rounded border border-white/30 px-3 py-1 hover:bg-white/10">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <div className="flex flex-1 flex-col md:flex-row">
        <nav aria-label="Portal" className="border-b border-line bg-wash md:w-60 md:shrink-0 md:border-b-0 md:border-r">
          <ul className="flex gap-1 overflow-x-auto p-2 text-sm md:flex-col md:p-3">
            {nav.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="block whitespace-nowrap rounded-md px-3 py-2 hover:bg-paper">
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <main id="main" className="min-w-0 flex-1 px-4 py-8 sm:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
