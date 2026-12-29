import { StoryDates } from "./StoryDates";
import { queueParams, reviewOrder, reviewSort, sortOptions } from "@/lib/security-news/queue-order";
import Link from "next/link";
import type { NewsCandidate, NewsSource, Prisma } from "@prisma/client";
import { NewsReviewStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { images, isCategory } from "@/lib/security-news/feed";
import { requireUser } from "@/lib/session";
import { EditorialNotes, relatedTitles } from "./EditorialNotes";
import { CollectionRefresh, ReviewControls, StoryActions, StoryCheckbox, Submit } from "./ReviewControls";
import { Maintenance } from "./Maintenance";
import { configAction, reviewAction } from "@/app/portal/actions/security-news";

export const metadata = { title: "Cybersecurity news review" };
const root = "/portal/admin/news";
const pageSize = 20;
const categories = Object.keys(images);
const sections = { queue: "Review queue", sources: "Sources & settings", history: "Collection history", delivery: "Email delivery", maintenance: "Clean Existing Summaries" };
type Query = Record<string, string | string[] | undefined>;
const text = (value: Query[string]) => typeof value === "string" ? value : "";
const time = (value: Date) => value.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";
const titleCase = (s: string) => s === "APPROVED" ? "Published" : s.slice(0, 1).toUpperCase() + s.slice(1).toLowerCase();

function Pager({ query, page, total }: { query: Query; page: number; total: number }) {
  if (total <= pageSize) return null;
  function href(n: number) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (typeof value === "string" && key !== "msg" && key !== "page") params.set(key, value);
    }
    params.set("page", String(n));
    return root + "?" + params.toString();
  }
  const last = Math.ceil(total / pageSize);
  return (
    <nav aria-label="Pagination" className="mt-4 flex flex-wrap items-center gap-3 text-sm">
      {page > 1 && <Link className="btn-secondary" href={href(page - 1)}>Previous</Link>}
      <span className="text-muted">Page {page} of {last}</span>
      {page < last && <Link className="btn-secondary" href={href(page + 1)}>Next</Link>}
    </nav>
  );
}
function CategoryOptions() {
  return categories.map(c => <option key={c} value={c}>{c}</option>);
}
function ReviewFields({ row }: { row: NewsCandidate }) {
  return <><input type="hidden" name="id" value={row.id} /><input type="hidden" name="revised" value={row.revised} /></>;
}
function EditStory({ row, context }: { row: NewsCandidate; context: string }) {
  return (
    <details className="mt-4 border-t border-line pt-3">
      <summary className="cursor-pointer text-sm font-semibold text-brand">Edit story</summary>
      <form action={reviewAction} className="mt-4 grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="queue" value={context} /><input type="hidden" name="op" value="edit" /><ReviewFields row={row} />
        <label className="label sm:col-span-2">Headline<input name="title" maxLength={350} required defaultValue={row.title} className="input mt-1" /></label>
        <label className="label sm:col-span-2">Summary (up to 650 characters, aim for 2–4 complete sentences)<textarea name="summary" maxLength={650} rows={4} required defaultValue={row.summary} className="input mt-1" /></label>
        <label className="label">Category<select name="category" defaultValue={row.category} className="input mt-1"><CategoryOptions /></select></label>
        <label className="label">Category image<select name="image" defaultValue={row.image} className="input mt-1">
          {Object.entries(images).map(([label, src]) => <option key={src} value={src}>{label}</option>)}
        </select></label>
        <div className="sm:col-span-2"><Submit>Save edits</Submit></div>
      </form>
    </details>
  );
}
async function Queue({ query, requestedPage }: { query: Query; requestedPage: number }) {
  const sort = reviewSort(text(query.sort));
  const rawStatus = text(query.status) || "PENDING";
  const status = Object.values(NewsReviewStatus).find(s => s === rawStatus);
  const category = text(query.category);
  const search = text(query.q).trim().slice(0, 200);
  const source = text(query.source);
  const run = text(query.run);
  const where: Prisma.NewsCandidateWhereInput = {
    status: rawStatus === "ALL" ? undefined : status ?? "PENDING",
    category: isCategory(category) ? category : undefined,
    sourceId: source || undefined, runId: run || undefined,
    OR: search ? [{ title: { contains: search, mode: "insensitive" } }, { publisher: { contains: search, mode: "insensitive" } }] : undefined,
  };
  const [counts, sources] = await Promise.all([
    db.newsCandidate.groupBy({ by: ["status"], where: { ...where, status: undefined, runId: undefined }, _count: true }), db.newsSource.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const countFor = (value: string) => counts.find(group => group.status === value)?._count ?? 0;
  const allCount = counts.reduce((n, group) => n + group._count, 0);
  // Status tabs are global within category/search/source filters; the selected run narrows only the story list.
  const total = run ? await db.newsCandidate.count({ where }) : where.status ? countFor(String(where.status)) : allCount;
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / pageSize)));
  const rows = await db.newsCandidate.findMany({
    where, orderBy: reviewOrder(sort), skip: (page - 1) * pageSize, take: pageSize,
    include: { post: { select: { slug: true, published: true } } },
  });
  const matches = await relatedTitles(rows);
  const selectable = rows.map(({ id, revised, title, status }) => ({ id, revised, title, status }));
  const currentStatus = rawStatus === "ALL" ? "ALL" : status ?? "PENDING";
  // A status-tab click returns to the full review queue; it must not carry a hidden collection filter.
  const filters = { q: search, source, category, sort };
  const context = queueParams({...filters,status:currentStatus,run,page:String(page)}).toString();
  const key = JSON.stringify([filters, run, currentStatus, page, text(query.msg), selectable]);
  return (
    <section>
      {run && (
        <div className="mb-4 rounded-lg border border-line bg-sunken px-4 py-3 text-sm">
          <p className="font-semibold">Viewing one collection only</p>
          <p className="mt-1 text-muted">The list below contains {total} remaining {total === 1 ? "article" : "articles"} from this collection. Deleted articles are not restored. Status tabs show overall counts and return to the full queue.</p>
          <a href={root+"?sort="+sort} className="mt-2 inline-block text-brand underline">Clear collection filter and view all news</a>
        </div>
      )}
      <nav aria-label="Article status" className="mb-4 flex flex-wrap gap-2">
        {[...Object.values(NewsReviewStatus), "ALL"].map(value => {
          const params = new URLSearchParams();
          for (const [name, filter] of Object.entries(filters)) {
            if (filter) params.set(name, filter);
          }
          params.set("status", value);
          // Use a full page load for these status tabs; client-side navigation fails in the Admin News view.
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          return <a key={value} href={`${root}?${params.toString()}`}
            aria-current={currentStatus === value ? "page" : undefined} className={currentStatus === value ? "btn-primary" : "btn-secondary"}>
            {titleCase(value)} ({value === "ALL" ? allCount : countFor(value)})
          </a>;
        })}
      </nav>
      <form method="get" className="card grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {run && <input type="hidden" name="run" value={run} />}
        <input type="hidden" name="status" value={currentStatus} />
        <label className="label">Category<select name="category" defaultValue={category} className="input mt-1"><option value="">All categories</option><CategoryOptions /></select></label>
        <label className="label">Feed source<select name="source" defaultValue={source} className="input mt-1"><option value="">All sources</option>{sources.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="label">Sort by<select className="input mt-1" name="sort" defaultValue={sort}>{Object.entries(sortOptions).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <label className="label">Headline or publisher<input className="input mt-1" type="search" name="q" maxLength={200} defaultValue={search} /></label>
        <div className="flex items-center gap-3"><button className="btn-secondary">Apply filters</button><Link href={root} className="text-sm text-brand underline">Reset</Link></div>
      </form>
      <div className="my-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="h2">{total} {total === 1 ? "story" : "stories"}{run ? " in this collection" : ""}</h2>
      </div>
      {currentStatus === "EXPIRED" && <p className="mb-4 text-sm text-muted">Pending stories expire automatically after 30 days in review. Their duplicate records prevent collection of the same articles again.</p>}
      {!rows.length && <p className="card text-muted">{run ? "No articles from this collection remain in the review database. Previously imported articles may have been deleted." : "No stories match these filters."}</p>}
      <ReviewControls key={key} rows={selectable} context={context}>
      <ul className="space-y-4">
        {rows.map(row => (
          <li className="card" key={row.id}>
            <div className="flex items-start gap-3">
              <StoryCheckbox id={row.id} title={row.title} />
              <div className="min-w-0">
                <h3 className="break-words text-lg font-semibold">{row.title}</h3>
                <p className="mt-1 text-sm text-muted">{titleCase(row.status)} · {row.publisher} · {row.category}</p>
                <StoryDates {...row} />
                <p className="mt-2 line-clamp-3 text-sm">{row.summary || "No usable source excerpt."}</p>
              </div>
            </div>
            <EditorialNotes row={row} matches={matches} />
            {row.status === "PENDING" && <EditStory row={row} context={context} />}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link className="btn-secondary" href={{ pathname: root + "/preview", query: { id: row.id, queue: context, ...(row.status === "PENDING" ? {} : { mode: "read" }) } }}>
                {row.status === "PENDING" ? "Preview for approval" : "Preview article"}
              </Link>
              {row.post?.published && <Link className="btn-secondary" href={"/news/" + row.post.slug}>View published story</Link>}
              <StoryActions story={{ id: row.id, revised: row.revised, title: row.title, status: row.status }} />
            </div>
          </li>
        ))}
      </ul>
      </ReviewControls>
      <Pager query={query} page={page} total={total} />
    </section>
  );
}

function SourceForm({ source }: { source?: NewsSource }) {
  return (
    <form action={configAction} className="mt-4 grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="op" value="source" />
      {source && <input type="hidden" name="id" value={source.id} />}
      <label className="label">Publisher name<input name="name" maxLength={140} required defaultValue={source?.name} className="input mt-1" /></label>
      <label className="label">HTTPS feed URL<input type="url" name="url" maxLength={1500} required defaultValue={source?.url} placeholder="https://…" className="input mt-1" /></label>
      <label className="label">Category<select name="category" defaultValue={source?.category} className="input mt-1"><CategoryOptions /></select></label>
      <label className="label">Priority (0–10)<input type="number" min={0} max={10} name="priority" required defaultValue={source?.priority ?? 5} className="input mt-1" /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={source?.enabled ?? true} /> Enable this source</label>
      <div className="sm:col-span-2"><button className="btn-primary">{source ? "Save source" : "Add source"}</button></div>
    </form>
  );
}

async function Sources() {
  const [settings, sources] = await Promise.all([
    db.newsSettings.findUnique({ where: { id: 1 } }),
    db.newsSource.findMany({ where: { removed: false }, orderBy: [{ priority: "desc" }, { name: "asc" }] }),
  ]);
  return (
    <div className="space-y-6">
      <section className="card">
        <h2 className="h2">Collection settings</h2>
        <p className="mt-1 text-sm text-muted">Scheduled collection runs every {settings?.intervalHours ?? 24} hours{settings?.enabled && settings.nextRun && <> · Next scheduled run {time(settings.nextRun)}</>}.</p>
        <form action={configAction} className="mt-4 grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="op" value="settings" />
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="enabled" defaultChecked={settings?.enabled ?? true} /> Enable scheduled collection</label>
          <label className="label">Daily candidate limit<input name="dailyLimit" required type="number" min={1} max={100} defaultValue={settings?.dailyLimit ?? 10} className="input mt-1" /></label>
          <label className="label">Maximum article age (days)<input name="freshnessDays" required type="number" min={1} max={30} defaultValue={settings?.freshnessDays ?? 7} className="input mt-1" /></label>
          <div><button className="btn-primary">Save settings</button></div>
        </form>
      </section>
      <section>
        <h2 className="h2">Feed sources</h2>
        <div className="mt-3 space-y-3">
          <details className="card border-dashed">
            <summary className="cursor-pointer font-semibold text-brand">Add a feed source</summary><SourceForm />
          </details>
          {sources.map(s => <details key={s.id} className="card">
            <summary className="cursor-pointer">
              <strong>{s.name}</strong> <span className="ml-2 text-sm text-muted">{s.enabled ? "Enabled" : "Disabled"} · {s.category} · Priority {s.priority}</span>
              {s.failureSince && <span className="ml-2 text-sm font-medium text-bad">Feed error</span>}
            </summary>
            {s.failureSince && <p className="mt-3 rounded-lg bg-accent-soft p-3 text-sm">Failing since {time(s.failureSince)}. {s.lastError}</p>}
            <SourceForm source={s} />
            <form action={configAction} className="mt-4 border-t border-line pt-3">
              <input type="hidden" name="id" value={s.id} /><button name="op" value="remove" className="btn-ghost text-bad">Remove source</button>
            </form>
          </details>)}
        </div>
      </section>
    </div>
  );
}

async function History({ requestedPage, query }: { requestedPage: number; query: Query }) {
  const total = await db.newsRun.count();
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / pageSize)));
  const rows = await db.newsRun.findMany({ orderBy: [{ startedAt: "desc" }, { id: "asc" }], take: pageSize, skip: (page - 1) * pageSize });
  const remaining = rows.length ? await db.newsCandidate.groupBy({ by: ["runId"], where: { runId: { in: rows.map(r => r.id) } }, _count: true }) : [];
  const remainingByRun = new Map(remaining.map(row => [row.runId, row._count]));
  return (
    <section className="card">
      <h2 className="h2">Collection history</h2>
      {!total ? <p className="mt-3 text-muted">No collection runs yet.</p> : <ul className="mt-3 divide-y divide-line">{rows.map(r => (
        <li key={r.id} className="py-3">
          <p className="font-semibold">{time(r.startedAt)} · {titleCase(r.status)}</p>
          <p className="mt-1 text-sm text-muted">{r.trigger} · {r.added} added{r.finishedAt && <> · Finished {time(r.finishedAt)}</>}</p>
          {Array.isArray(r.errors) && r.errors.length > 0 && <ul className="mt-1 list-inside list-disc text-sm text-bad">{r.errors.map((e, i) => <li key={i}>{String(e)}</li>)}</ul>}
          {r.added > 0 && (remainingByRun.get(r.id) ?? 0) > 0 && (
            // Full navigation avoids the intermittent client-side transition problem in this admin page.
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a className="mt-2 inline-block text-sm text-brand underline" href={`${root}?run=${encodeURIComponent(r.id)}&status=ALL`}>Review this collection ({remainingByRun.get(r.id)} remaining)</a>
          )}
          {r.added > 0 && !(remainingByRun.get(r.id) ?? 0) && <p className="mt-2 text-sm text-muted">No articles remain from this collection.</p>}
        </li>
      ))}</ul>}
      <Pager page={page} total={total} query={query} />
    </section>
  );
}

async function Delivery({ requestedPage, query }: { requestedPage: number; query: Query }) {
  const day = new Date().toISOString().slice(0, 10);
  const [total, today, month] = await Promise.all([
    db.newsDelivery.count(), db.mailUsage.findUnique({ where: { day } }),
    db.mailUsage.aggregate({ where: { day: { startsWith: day.slice(0, 7) } }, _sum: { attempts: true } }),
  ]);
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / pageSize)));
  const rows = await db.newsDelivery.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize,
    select: { id: true, state: true, userId: true, subject: true, attempts: true, createdAt: true, retryAt: true, sentAt: true },
  });
  const users = await db.user.findMany({ where: { id: { in: rows.map(r => r.userId) } }, select: { id: true, name: true } });
  const names = new Map(users.map(u => [u.id, u.name]));
  return (
    <section className="card">
      <h2 className="h2">Email delivery</h2>
      <p className="mt-2 text-sm text-muted">Mail attempts across the toolkit · {today?.attempts ?? 0} today · {month._sum.attempts ?? 0} this month (UTC)</p>
      {!total ? <p className="mt-3 text-muted">No news email deliveries yet.</p> : <ul className="mt-3 divide-y divide-line">
        {rows.map(r => <li key={r.id} className="py-3 text-sm">
          <p className="font-semibold">{r.subject} · {titleCase(r.state)}</p>
          <p className="mt-1 text-muted">{names.get(r.userId) ?? "Former administrator"} · Queued {time(r.createdAt)} · {r.attempts} attempts
            {r.sentAt && <> · Sent {time(r.sentAt)}</>}
            {["QUEUED", "RETRY", "SENDING"].includes(r.state) && <> · Next check {time(r.retryAt)}</>}</p>
        </li>)}
      </ul>}
      <Pager query={query} page={page} total={total} />
    </section>
  );
}

export default async function NewsDashboard({ searchParams }: { searchParams: Promise<Query> }) {
  const admin = await requireUser(["ADMIN"]);
  const query = await searchParams;
  const view = text(query.view);
  const section = Object.hasOwn(sections, view) ? view as keyof typeof sections : "queue";
  const p = Number(text(query.page));
  const requestedPage = Number.isSafeInteger(p) && p >= 1 ? p : 1;
  const midnight = new Date();
  midnight.setUTCHours(0, 0, 0, 0);
  const day = { collectedAt: { gte: midnight, lt: new Date(+midnight + 86400000) } };
  const [pending, settings, latest, successful, collected, deleted] = await Promise.all([
    db.newsCandidate.count({ where: { status: "PENDING" } }),
    db.newsSettings.findUnique({ where: { id: 1 } }),
    db.newsRun.findFirst({ orderBy: { startedAt: "desc" } }),
    db.newsRun.findFirst({ where: { status: "SUCCESS" }, orderBy: { finishedAt: "desc" }, select: { finishedAt: true } }),
    db.newsCandidate.count({ where: day }),
    db.newsTombstone.count({ where: day }),
  ]);
  const used = collected + deleted;
  const limit = settings?.dailyLimit ?? 10;
  const queued = !!settings?.requestedAt;
  const running = latest?.status === "RUNNING";
  const active = queued || running;
  const collection = running ? "Collection in progress" : queued ? "Request queued"
    : latest?.status === "FAILED" ? "Collection failed" : latest?.status === "PARTIAL" ? "Collection completed with source errors"
    : latest?.status === "SUCCESS" ? latest.added ? "Collection completed" : "No new eligible articles found" : "No collection runs yet";
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="h1">Cybersecurity news</h1><p className="mt-2 text-sm text-muted">{pending} awaiting review</p></div>
        <form action={configAction}><input type="hidden" name="op" value="fetch" /><Submit className="btn-secondary" busy="Queuing request…" disabled={active || used >= limit}>Fetch News Now</Submit></form>
      </div>
      <CollectionRefresh active={active} />
      <section aria-label="Collection status" aria-live="polite" className="rounded-lg border border-line bg-sunken px-4 py-3 text-sm">
        <strong>{collection}</strong>
        {queued && settings.requestedAt && <p className="mt-1">Requested {time(settings.requestedAt)}. The installed scheduler checks every five minutes. A running backup or collection can delay pickup.</p>}
        {latest && !queued && <p className="mt-1">{latest.added} newly imported · Started {time(latest.startedAt)}{latest.finishedAt && <> · Finished {time(latest.finishedAt)}</>}</p>}
        <p className="mt-1 text-muted">{used >= limit ? "Daily collection limit reached" : "Daily collection limit"} · {used} of {limit} used (UTC){successful?.finishedAt && <> · Last successful collection {time(successful.finishedAt)}</>}</p>
        {(latest?.status === "FAILED" || latest?.status === "PARTIAL") && <Link href="?view=history" className="mt-2 inline-block text-brand underline">View collection errors</Link>}
      </section>
      {!!text(query.msg) && <p role="status" className="card bg-brand-soft">{text(query.msg).slice(0, 500)}</p>}
      <nav aria-label="News administration" className="flex flex-wrap gap-2 border-b border-line pb-4">
        {Object.entries(sections).map(([key, label]) => {
          const href = key === "queue" ? root : root + "?view=" + key;
          const active = section === key;
          const className = active ? "btn-primary" : "btn-secondary";
          if (key === "queue" || key === "sources") {
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            return <a key={key} href={href} aria-current={active ? "page" : undefined} className={className}>{label}</a>;
          }
          return <Link key={key} href={href} aria-current={active ? "page" : undefined} className={className}>{label}</Link>;
        })}
      </nav>
      {section === "queue" && <Queue query={query} requestedPage={requestedPage} />}
      {section === "sources" && <Sources />}
      {section === "history" && <History query={query} requestedPage={requestedPage} />}
      {section === "maintenance" && <Maintenance requestedPage={requestedPage} userId={admin.id} />}
      {section === "delivery" && <Delivery query={query} requestedPage={requestedPage} />}
    </div>
  );
}
