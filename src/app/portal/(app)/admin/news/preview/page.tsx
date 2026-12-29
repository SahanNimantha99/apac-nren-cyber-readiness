import { StoryDates } from "../StoryDates";
import { queueHref, returnParams, reviewOrder } from "@/lib/security-news/queue-order";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { NewsMeta, CuratedStoryBody } from "@/components/news";
import { db } from "@/lib/db";
import { EditorialNotes, relatedTitles } from "../EditorialNotes";
import { Submit } from "../ReviewControls";
import { cleanText, eventInfo, validSummary } from "@/lib/security-news/feed";
import { previewTicket } from "@/lib/security-news/review";
import { requireUser } from "@/lib/session";
import { reviewAction } from "@/app/portal/actions/security-news";

export const metadata = { title: "Preview cybersecurity news" };


function Approve({ ticket, label, confirmation, context }: { context:string; ticket: string; label: string; confirmation: string }) {
  return (
    <form action={reviewAction} className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
      <input type="hidden" name="op" value="approve" /><input type="hidden" name="ticket" value={ticket} /><input type="hidden" name="queue" value={context} />
      <label className="flex items-center gap-2 text-sm"><input required type="checkbox" name="confirm" value="yes" />{confirmation}</label>
      <Submit busy="Publishing…">{label}</Submit>
    </form>
  );
}

export default async function NewsPreview({ searchParams }: { searchParams: Promise<{ id?: string | string[]; msg?: string; mode?: string; queue?: string }> }) {
  const user = await requireUser(["ADMIN"]);
  const params = await searchParams;
  const back = returnParams(params.queue), context = back.toString(), queue = queueHref(context);
  const readonly = params.mode === "read";
  const ids = [...new Set(typeof params.id === "string" ? [params.id] : params.id ?? [])];
  const validSelection = ids.length >= 1 && ids.length <= 20 && ids.every(id => id && id.length <= 128);
  const rows = validSelection ? await db.newsCandidate.findMany({
    where: { id: { in: ids }, status: readonly ? undefined : "PENDING" }, orderBy: reviewOrder(back.get("sort")),
  }) : [];
  const matches = await relatedTitles(rows);
  const cutoff = Date.now() - 30 * 86400000;
  const issues = new Map(rows.map(row => {
    if (+(row.pendingSince ?? row.collectedAt) <= cutoff) return [row.id, "The 30-day review period for this article has expired."];
    return [row.id, validSummary(row.summary) ? "" : "Enter a usable summary of complete sentences, up to 650 characters, before approving."];
  }));
  const complete = validSelection && rows.length === ids.length;
  return (
    <div className="space-y-6">
      <Link className="inline-flex items-center gap-2 text-sm font-semibold text-brand hover:underline" href={queue}><ArrowLeft className="h-4 w-4" aria-hidden />Review queue</Link>
      <div><h1 className="h1">{readonly ? "Article preview" : "Preview for publication"}</h1><p className="mt-2 text-muted">Check the headline, attribution, summary and image before publishing.</p></div>
      {params.msg && <p role="status" className="card bg-brand-soft">{params.msg.slice(0, 500)}</p>}
      {!complete && <p role="alert" className="card bg-accent-soft">{!validSelection ? "Select 1–20 pending stories from the review queue." : "One or more selected stories are no longer awaiting review. Return to the queue to update your selection."}</p>}
      {rows.map(row => {
        const post = { ...row, candidate: row, body: row.summary, author: row.publisher, slug: "" };
        return (
          <article key={row.id} className="card mx-auto max-w-3xl">
            <h2 className="text-2xl font-bold tracking-tight">{row.title}</h2>
            <NewsMeta post={post} className="mt-3" /><StoryDates {...row} />
            <div className="mt-5"><CuratedStoryBody source={row} summary={row.summary} event={eventInfo(row.originalTitle, row.originalSummary, row.originalUrl)} /></div>
            <EditorialNotes row={row} matches={matches} />
            <details className="mt-4 border-t border-line pt-3 text-sm"><summary className="cursor-pointer font-semibold">Stored source material</summary>
              <p className="mt-3 font-semibold">{row.originalTitle}</p>
              <p className="mt-1 max-h-64 overflow-y-auto whitespace-pre-line">{cleanText(row.originalSummary)}</p>
            </details>
            {!readonly && (issues.get(row.id) ? <p className="mt-4 rounded-lg bg-accent-soft p-3 text-sm">{issues.get(row.id)} <Link href={queue} className="text-brand underline">Return to review</Link></p> :
              <Approve context={context} ticket={previewTicket(user.id, [row])} label="Publish story" confirmation="I reviewed this story and its editorial notes for publication." />)}
          </article>
        );
      })}
      {!readonly && complete && rows.length > 1 && ![...issues.values()].some(Boolean) && <section className="card mx-auto max-w-3xl">
        <h2 className="h2">Approve all {rows.length} stories</h2>
        <Approve context={context} ticket={previewTicket(user.id, rows)} label="Publish all previewed stories" confirmation={`I reviewed all ${rows.length} stories and their editorial notes for publication.`} />
      </section>}
    </div>
  );
}
