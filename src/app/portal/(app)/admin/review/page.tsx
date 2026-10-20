import Link from "next/link";
import { db } from "@/lib/db";
import { StatusPill } from "@/components/ui";
import { HelpTip } from "@/components/help";

export const metadata = { title: "Review queue" };

export default async function ReviewQueue() {
  const subs = await db.submission.findMany({
    where: { status: { in: ["SUBMITTED", "RETURNED", "APPROVED", "DRAFT"] }, round: { isBaseline: false } },
    include: { nren: true, round: true },
    orderBy: [{ submittedAt: "asc" }],
  });
  const order = ["SUBMITTED", "RETURNED", "DRAFT", "APPROVED"];
  subs.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));

  return (
    <div className="space-y-6">
      <h1 className="h1">Review queue</h1>
      <HelpTip topic="admin-review" />
      {subs.length === 0 && <p className="card text-muted">No submissions yet for the annual rounds.</p>}
      {subs.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="table min-w-[640px]">
            <thead><tr><th>NREN</th><th>Year</th><th>Status</th><th>Submitted</th><th /></tr></thead>
            <tbody>
              {subs.map((s) => (
                <tr key={s.id}>
                  <td className="font-medium">{s.nren.name}</td>
                  <td>{s.round.year}</td>
                  <td><StatusPill status={s.status} /></td>
                  <td className="text-sm text-muted">{s.submittedAt?.toLocaleString("en-GB") ?? "—"}</td>
                  <td className="text-right">
                    <Link href={`/portal/admin/review/${s.id}`} className={s.status === "SUBMITTED" ? "btn-primary" : "text-sm text-brand hover:underline"}>
                      {s.status === "SUBMITTED" ? "Review" : "View"}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
