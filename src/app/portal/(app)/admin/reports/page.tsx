import { db } from "@/lib/db";

export const metadata = { title: "Reports" };

export default async function Reports() {
  const since = new Date(Date.now() - 90 * 24 * 3600_000);
  const [tools, logins, submissions, activity] = await Promise.all([
    db.tool.findMany({ orderBy: { downloads: "desc" } }),
    db.auditLog.count({ where: { action: "user.login", createdAt: { gte: since } } }),
    db.auditLog.count({ where: { action: "assessment.submitted", createdAt: { gte: since } } }),
    db.auditLog.groupBy({ by: ["action"], where: { createdAt: { gte: since } }, _count: true, orderBy: { _count: { action: "desc" } } }),
  ]);
  const total = tools.reduce((s, t) => s + t.downloads, 0);

  return (
    <div className="space-y-6">
      <h1 className="h1">Reports</h1>
      <div className="card flex flex-wrap gap-3">
        <a href="/portal/admin/reports/export?type=scores" className="btn-primary">Export all scores (CSV)</a>
        <a href="/portal/admin/reports/export?type=answers" className="btn-secondary">Export all answers (CSV)</a>
        <a href="/portal/admin/reports/export?type=downloads" className="btn-secondary">Export tool downloads (CSV)</a>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <h2 className="h2">Tool downloads</h2>
          <p className="text-sm text-muted">{total} in total, for impact reporting to the funder.</p>
          <ul className="mt-4 space-y-2">
            {tools.map((t) => (
              <li key={t.id}>
                <div className="flex justify-between text-sm"><span>{t.title}</span><strong className="tabular-nums">{t.downloads}</strong></div>
                <div className="h-2 rounded-full bg-sunken"><div className="h-2 rounded-full bg-brand" style={{ width: `${total ? (t.downloads / Math.max(...tools.map((x) => x.downloads))) * 100 : 0}%` }} /></div>
              </li>
            ))}
          </ul>
        </div>
        <div className="card">
          <h2 className="h2">Portal activity (last 90 days)</h2>
          <p className="mt-2">{logins} sign-ins · {submissions} submissions</p>
          <table className="table mt-4">
            <thead><tr><th>Action</th><th className="text-right">Count</th></tr></thead>
            <tbody>
              {activity.map((a) => (
                <tr key={a.action}><td><code>{a.action}</code></td><td className="text-right tabular-nums">{a._count}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
