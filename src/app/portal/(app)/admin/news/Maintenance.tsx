import { StoryDates } from "./StoryDates";
import Link from "next/link";
import { db } from "@/lib/db";
import { repairDraft, previewTicket } from "@/lib/security-news/review";
import { reviewAction } from "@/app/portal/actions/security-news";
import { Submit } from "./ReviewControls";

export async function Maintenance({ requestedPage, userId }: { requestedPage: number; userId: string }) {
  const where = { status: "PENDING" as const, revised: 0 };
  const total = await db.newsCandidate.count({ where });
  const last = Math.max(1, Math.ceil(total / 20));
  const page = Math.min(requestedPage, last);
  const rows = await db.newsCandidate.findMany({ where, orderBy: [{ publishedAt: "desc" }, { id: "asc" }], take: 20, skip: (page - 1) * 20 });
  const proposals = rows.flatMap(row => {
    const change = repairDraft(row);
    return change ? [{ row, change }] : [];
  });
  return <section className="space-y-4">
    <h2 className="h2">Clean Existing Summaries</h2>
    <p className="max-w-3xl text-sm text-muted">Preview corrections for unedited, pending stories using their stored source text. Published stories and previously edited stories are excluded. Older imports may lack paragraph breaks, registration links or complete sentences. Open the original article to check missing details before editing a story.</p>
    <p className="font-medium">{proposals.length} proposed {proposals.length === 1 ? "change" : "changes"} among {rows.length} eligible stories on this page</p>
    {proposals.map(({ row, change }) => <article key={row.id} className="card">
      <h3 className="font-semibold">{row.title}</h3><p className="mt-1 text-sm text-muted">{row.publisher}</p><StoryDates {...row} />
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div><h4 className="text-sm font-semibold">Current</h4><p className="mt-1 max-h-52 overflow-auto whitespace-pre-line text-sm">{row.summary || "No summary"}</p>
          <p className="mt-2 text-xs text-muted">{row.category} · {row.tags.join(", ") || "No relevance tags"}</p></div>
        <div><h4 className="text-sm font-semibold">Proposed</h4><p className="mt-1 whitespace-pre-line text-sm">{change.summary || "No complete excerpt remains. Edit the story before publishing."}</p>
          <p className="mt-2 text-xs text-muted">{change.category} · {change.tags.join(", ") || "No relevance tags"}</p></div>
      </div>
    </article>)}
    {proposals.length > 0 && <form action={reviewAction} className="card space-y-3">
      <input type="hidden" name="op" value="repair" /><input type="hidden" name="ticket" value={previewTicket(userId, proposals.map(p => p.row), "repair")} />
      <label className="flex gap-2 text-sm"><input type="checkbox" required name="confirm" value="yes" />I reviewed all {proposals.length} proposed changes on this page.</label>
      <Submit busy="Applying corrections…">Apply previewed changes</Submit>
    </form>}
    {last > 1 && <nav aria-label="Maintenance pages" className="flex items-center gap-3 text-sm">
      {page > 1 && <Link href={`?view=maintenance&page=${page - 1}`} className="btn-secondary">Previous</Link>} Page {page} of {last}
      {page < last && <Link href={`?view=maintenance&page=${page + 1}`} className="btn-secondary">Next</Link>}
    </nav>}
  </section>;
}
