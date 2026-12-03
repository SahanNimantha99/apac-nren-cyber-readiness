import { SessionChangeNotice } from "@/components/SessionChangeNotice";
import Link from "next/link";
import { ExternalLink, LogOut } from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { PortalNav, PortalSidebar, type NavGroup } from "@/components/PortalNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { logout } from "../actions/auth";

export const dynamic = "force-dynamic";

async function navFor(role: string): Promise<NavGroup[]> {
  const help: NavGroup = { title: "Support", items: [{ href: "/portal/assistant", label: "Cybersecurity AI assistant", icon: "help" }, { href: "/portal/help", label: "Help & guide", icon: "help" }] };
  if (role === "VIEWER") return [{ title: "Project viewer", items: [{href:"/portal/viewer",label:"NREN results & history",icon:"reports"}] }, help];
  if (role === "ADMIN") {
    const [pending, queue, news] = await Promise.all([
      db.user.count({ where: { status: "PENDING" } }),
      db.submission.count({ where: { status: "SUBMITTED" } }),
      db.newsCandidate.count({ where: { status: "PENDING" } }),
    ]);
    return [
      {
        title: "Project admin",
        items: [
          { href: "/portal/admin", label: "Overview", icon: "dashboard" },
          { href: "/portal/admin/users", label: "Sign-ups & users", icon: "users", badge: pending },
          { href: "/portal/admin/review", label: "Review queue", icon: "review", badge: queue },
          { href: "/portal/admin/rounds", label: "Rounds & publishing", icon: "rounds" },
        ],
      },
      {
        title: "Data",
        items: [
          { href: "/portal/admin/nrens", label: "NRENs", icon: "nrens" },
          { href: "/portal/admin/checks", label: "Technical checks", icon: "checks" },
          { href: "/portal/admin/questions", label: "Question bank", icon: "questions" },
          { href: "/portal/admin/settings", label: "Scoring settings", icon: "settings" },
        ],
      },
      {
        title: "Site",
        items: [
          { href: "/portal/admin/news", label: "Cybersecurity news", icon: "content", badge: news },
          { href: "/portal/admin/content", label: "Content & tools", icon: "content" },
          { href: "/portal/admin/assistant", label: "AI management", icon: "settings" },
          { href: "/portal/admin/download-analytics", label: "Tool download analytics", icon: "reports" },
          { href: "/portal/admin/reports", label: "Reports", icon: "reports" },
          { href: "/portal/admin/audit", label: "Audit log", icon: "audit" },
        ],
      },
      help,
    ];
  }
  const groups: NavGroup[] = [
    {
      title: "My NREN",
      items: [
        { href: "/portal", label: "Dashboard", icon: "dashboard" },
        { href: "/portal/assessment", label: "Annual assessment", icon: "assessment" },
        { href: "/portal/recommendations", label: "Recommendations", icon: "recommendations" },
        { href: "/portal/history", label: "History", icon: "history" },
      ],
    },
  ];
  if (role === "APPROVER") {
    groups.push({
      title: "Approver",
      items: [
        { href: "/portal/team", label: "Team", icon: "team" },
        { href: "/portal/consent", label: "Publication consent", icon: "consent" },
      ],
    });
  }
  return [...groups, help];
}

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const groups = await navFor(user.role);
  const initials = user.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="flex flex-1 flex-col">
      <SessionChangeNotice />
      <header className="sticky top-0 z-40 h-16 border-b border-line bg-paper/85 backdrop-blur print:hidden">
        <div className="flex h-full items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <PortalNav groups={groups} />
            <Link href="/portal" className="flex items-center gap-2.5 font-bold">
              <LogoMark className="h-8 w-8" />
              <span className="leading-tight">
                NREN Portal
                <span className="block text-xs font-medium text-muted">
                  {user.role === "ADMIN" ? "Project administration" : user.role === "VIEWER" ? "Project viewer · read only" : user.nren?.name}
                </span>
              </span>
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/" className="btn-ghost hidden sm:inline-flex">
              Public site <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </Link>
            <ThemeToggle />
            <div className="hidden items-center gap-2 border-l border-line pl-3 sm:flex">
              <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand">
                {initials}
              </span>
              <span className="text-sm leading-tight">
                <span className="block font-medium">{user.name}</span>
                <span className="block text-xs text-muted capitalize">{user.role.toLowerCase()}</span>
              </span>
            </div>
            <form action={logout}>
              <button className="btn-ghost" title="Sign out">
                <LogOut className="h-4 w-4" aria-hidden />
                <span className="hidden lg:inline">Sign out</span>
              </button>
            </form>
          </div>
        </div>
      </header>
      <div className="flex flex-1">
        <PortalSidebar groups={groups} />
        <main id="main" className="min-w-0 flex-1 px-4 py-8 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
