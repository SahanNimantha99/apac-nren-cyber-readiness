import Link from "next/link";
import { db } from "@/lib/db";

export const metadata = { title: "Audit log" };

const PAGE = 100;

export default async function Audit({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const where = sp.q
    ? { OR: [{ action: { contains: sp.q } }, { target: { contains: sp.q } }, { user: { email: { contains: sp.q } } }] }
    : {};
  const [logs, count] = await Promise.all([
    db.auditLog.findMany({ where, include: { user: true }, orderBy: { createdAt: "desc" }, take: PAGE, skip: (page - 1) * PAGE }),
    db.auditLog.count({ where }),
  ]);

  return (
    <div className="space-y-4">
      <h1 className="h1">Audit log</h1>
      <p className="text-sm text-muted">Every sign-in, answer change, review, score and setting change: who, what and when.</p>
      <form className="flex max-w-md gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Filter by action, target or email" className="input" aria-label="Filter" />
        <button className="btn-secondary">Filter</button>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="table min-w-[800px]">
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Detail</th></tr></thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap text-xs">{l.createdAt.toLocaleString("en-GB")}</td>
                <td className="text-sm">{l.user?.email ?? "system"}</td>
                <td><code className="text-xs">{l.action}</code></td>
                <td className="text-sm">{l.target}</td>
                <td className="max-w-md break-all font-mono text-xs text-muted">{l.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex justify-between text-sm">
        <span className="text-muted">{count} entries</span>
        <span className="flex gap-3">
          {page > 1 && <Link href={`?q=${sp.q ?? ""}&page=${page - 1}`} className="text-brand">← Newer</Link>}
          {page * PAGE < count && <Link href={`?q=${sp.q ?? ""}&page=${page + 1}`} className="text-brand">Older →</Link>}
        </span>
      </div>
    </div>
  );
}
