import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { openRound } from "@/lib/portal";
import { HelpTip } from "@/components/help";

export const metadata = { title: "Admin" };

export default async function AdminHome() {
  await requireUser(["ADMIN"]);
  const round = await openRound();
  const [pendingUsers, queue, nrens, published, recent, pendingNews, failingFeeds, failedMail, lastNewsRun] = await Promise.all([
    db.user.count({ where: { status: "PENDING" } }),
    db.submission.count({ where: { status: "SUBMITTED" } }),
    db.nren.count({ where: { active: true } }),
    db.scoreRecord.count({ where: { published: true } }),
    db.auditLog.findMany({ include: { user: true }, orderBy: { createdAt: "desc" }, take: 8 }),
    db.newsCandidate.count({ where: { status: "PENDING" } }),
    db.newsSource.count({ where: { enabled: true, removed: false, failureSince: { not: null } } }),
    db.newsDelivery.count({ where: { state: "FAILED", createdAt: { gte: new Date(Date.now() - 7 * 86400000) } } }),
    db.newsRun.findFirst({ orderBy: { startedAt: "desc" }, select: { status: true } }),
  ]);
  const roundSubs = round ? await db.submission.groupBy({ by: ["status"], where: { roundId: round.id }, _count: true }) : [];

  const collectionFailed = lastNewsRun?.status === "FAILED" || lastNewsRun?.status === "PARTIAL";
  const tiles = [
    { label: "Sign-ups awaiting approval", value: pendingUsers, href: "/portal/admin/users", hot: pendingUsers > 0 },
    { label: "Submissions to review", value: queue, href: "/portal/admin/review", hot: queue > 0 },
    { label: "News awaiting review", value: pendingNews, href: "/portal/admin/news", hot: pendingNews > 0 },
    { label: "Active NRENs", value: nrens, href: "/portal/admin/nrens" },
    { label: "Published scores", value: published, href: "/portal/admin/rounds" },
  ];

  return (
    <div className="space-y-6">
      <h1 className="h1">Project admin</h1>
      <HelpTip topic="admin-overview" open />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {tiles.map((t) => (
          <li key={t.label}>
            <Link href={t.href} className={`card block hover:border-brand ${t.hot ? "border-accent bg-accent-soft" : ""}`}>
              <p className="text-sm text-muted">{t.label}</p>
              <p className="text-3xl font-bold tabular-nums">{t.value}</p>
            </Link>
          </li>
        ))}
      </ul>
      {(collectionFailed || failingFeeds > 0 || failedMail > 0) && (
        <section className="card border-accent bg-accent-soft">
          <h2 className="text-lg font-semibold">News collection alerts</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {collectionFailed && <li><Link href="/portal/admin/news?view=history" className="text-brand underline">Latest collection {lastNewsRun?.status === "PARTIAL" ? "completed with errors" : "failed"}</Link></li>}
            {failingFeeds > 0 && <li><Link href="/portal/admin/news?view=sources" className="text-brand underline">{failingFeeds} enabled {failingFeeds === 1 ? "feed needs" : "feeds need"} attention</Link></li>}
            {failedMail > 0 && <li><Link href="/portal/admin/news?view=delivery" className="text-brand underline">{failedMail} failed email {failedMail === 1 ? "delivery" : "deliveries"} in the past week</Link></li>}
          </ul>
        </section>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <h2 className="h2">Current round</h2>
          {round ? (
            <>
              <p className="mt-2">
                <strong>{round.year}</strong> is open{round.deadline && <> · deadline {round.deadline.toLocaleDateString("en-GB")}</>}
              </p>
              <ul className="mt-3 space-y-1 text-sm">
                {roundSubs.map((s) => (
                  <li key={s.status}>{s.status.toLowerCase()}: <strong>{s._count}</strong></li>
                ))}
                <li className="text-muted">not started: {nrens - roundSubs.reduce((a, s) => a + s._count, 0)}</li>
              </ul>
            </>
          ) : (
            <p className="mt-2 text-muted">No round open. <Link href="/portal/admin/rounds" className="text-brand hover:underline">Manage rounds</Link></p>
          )}
        </div>
        <div className="card">
          <h2 className="h2">Recent activity</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {recent.map((r) => (
              <li key={r.id}>
                <span className="text-muted">{r.createdAt.toLocaleString("en-GB")}</span> · {r.user?.name ?? "system"} · <code>{r.action}</code> {r.target}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
