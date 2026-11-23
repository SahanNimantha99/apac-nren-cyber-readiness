import { ActionForm } from "@/components/ActionForm";
import { db } from "@/lib/db";
import { DOMAINS } from "@/lib/framework-data";
import { saveNews, savePage, saveTool } from "../../../actions/admin";
import { HelpTip } from "@/components/help";

export const metadata = { title: "Content & tools" };

type Tool = Awaited<ReturnType<typeof db.tool.findMany>>[number];
type Post = Awaited<ReturnType<typeof db.newsPost.findMany>>[number];

function ToolFields({ t }: { t?: Tool }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {t && <input type="hidden" name="id" value={t.id} />}
      <div className="sm:col-span-2"><label className="label">Title</label><input name="title" defaultValue={t?.title} required className="input" /></div>
      <div>
        <label className="label">Section on the Tools page</label>
        <select name="category" defaultValue={t?.category ?? "toolkit"} className="input">
          <option value="online">Try it online</option>
          <option value="toolkit">Self-assessment toolkit</option>
          <option value="report">Reports and frameworks</option>
        </select>
      </div>
      <div><label className="label">Order in section (toolkit: tool number)</label><input name="sortOrder" type="number" min="0" max="99" defaultValue={t?.sortOrder ?? 0} className="input w-28" /></div>
      <div className="sm:col-span-2"><label className="label">One-line purpose</label><input name="purpose" defaultValue={t?.purpose} className="input" /></div>
      <div>
        <label className="label">Domain it helps</label>
        <select name="domainKey" defaultValue={t?.domainKey ?? ""} className="input">
          <option value="">General / all domains</option>
          {DOMAINS.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}
        </select>
      </div>
      <div><label className="label">Format</label><input name="format" defaultValue={t?.format} placeholder="PDF, Python CLI…" className="input" /></div>
      <div><label className="label">Version</label><input name="version" defaultValue={t?.version} className="input" /></div>
      <div><label className="label">Release date</label><input name="releasedAt" type="date" defaultValue={t?.releasedAt.toISOString().slice(0, 10)} className="input" /></div>
      <div><label className="label">Licence</label><input name="licence" defaultValue={t?.licence} placeholder="CC BY 4.0, MIT…" className="input" /></div>
      <div><label className="label">Repository / link</label><input name="url" defaultValue={t?.url ?? ""} placeholder="https://… (leave empty for “coming soon”)" className="input" /></div>
      <div className="sm:col-span-2"><label className="label">…or upload a file (replaces the link)</label><input name="file" type="file" className="block text-sm" /></div>
      <label className="flex gap-2 text-sm"><input type="checkbox" name="published" defaultChecked={t?.published ?? true} /> Published</label>
      {t && <label className="flex gap-2 text-sm text-bad"><input type="checkbox" name="delete" /> Delete this tool</label>}
    </div>
  );
}

function NewsFields({ p }: { p?: Post }) {
  return (
    <div className="space-y-3">
      {p && <input type="hidden" name="id" value={p.id} />}
      <div><label className="label">Title</label><input name="title" defaultValue={p?.title} required className="input" /></div>
      <div><label className="label">Author</label><input name="author" list={`news-authors-${p?.id ?? "new"}`} defaultValue={p?.author ?? "Project team"} maxLength={120} className="input" /><datalist id={`news-authors-${p?.id ?? "new"}`}><option value="Project team" /><option value="Prof. Roshan Ragel" /></datalist></div>
      <div><label className="label">Date</label><input name="date" type="date" defaultValue={(p?.publishedAt ?? new Date()).toISOString().slice(0, 10)} className="input w-48" /></div>
      <div><label className="label">Text (blank line = new paragraph)</label><textarea name="body" rows={5} defaultValue={p?.body} className="input" /></div>
      <label className="flex gap-2 text-sm"><input type="checkbox" name="published" defaultChecked={p?.published ?? true} /> Published</label>
      {p && <label className="flex gap-2 text-sm text-bad"><input type="checkbox" name="delete" /> Delete this post</label>}
    </div>
  );
}

export default async function Content() {
  const [pages, tools, news] = await Promise.all([
    db.page.findMany({ orderBy: { key: "asc" } }),
    db.tool.findMany({ orderBy: [{ category: "asc" }, { sortOrder: "asc" }] }),
    db.newsPost.findMany({ where: { candidate: null }, orderBy: { publishedAt: "desc" } }),
  ]);

  return (
    <div className="space-y-10">
      <h1 className="h1">Content &amp; tools</h1>
      <HelpTip topic="admin-content" />

      <section>
        <h2 className="h2">Tools page</h2>
        <ul className="mt-4 space-y-3">
          {tools.map((t) => (
            <li key={t.id}>
              <details className="card">
                <summary className="flex cursor-pointer justify-between gap-2">
                  <span><strong>{t.title}</strong> v{t.version} {!t.published && <span className="text-muted">(hidden)</span>}</span>
                  <span className="text-sm text-muted">{t.downloads} downloads</span>
                </summary>
                <div className="mt-4"><ActionForm action={saveTool} submitLabel="Save tool"><ToolFields t={t} /></ActionForm></div>
              </details>
            </li>
          ))}
          <li>
            <details className="card border-dashed">
              <summary className="cursor-pointer font-semibold text-brand">+ Add a tool or document</summary>
              <div className="mt-4"><ActionForm action={saveTool} submitLabel="Add tool"><ToolFields /></ActionForm></div>
            </details>
          </li>
        </ul>
      </section>

      <section>
        <h2 className="h2">Project updates</h2>
        <ul className="mt-4 space-y-3">
          <li>
            <details className="card border-dashed">
              <summary className="cursor-pointer font-semibold text-brand">+ New post</summary>
              <div className="mt-4"><ActionForm action={saveNews} submitLabel="Publish post"><NewsFields /></ActionForm></div>
            </details>
          </li>
          {news.map((p) => (
            <li key={p.id}>
              <details className="card">
                <summary className="cursor-pointer"><strong>{p.title}</strong> <span className="text-sm text-muted">{p.publishedAt.toLocaleDateString("en-GB")}</span></summary>
                <div className="mt-4"><ActionForm action={saveNews} submitLabel="Save post"><NewsFields p={p} /></ActionForm></div>
              </details>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="h2">Pages</h2>
        <ul className="mt-4 space-y-3">
          {pages.map((p) => (
            <li key={p.key}>
              <details className="card">
                <summary className="cursor-pointer"><strong>{p.title}</strong> <span className="text-sm text-muted">/{p.key}</span></summary>
                <div className="mt-4">
                  <ActionForm action={savePage} submitLabel="Save page">
                    <input type="hidden" name="key" value={p.key} />
                    <div><label className="label">Title</label><input name="title" defaultValue={p.title} className="input" /></div>
                    <div><label className="label">Text (blank line = new paragraph)</label><textarea name="body" rows={10} defaultValue={p.body} className="input" /></div>
                  </ActionForm>
                </div>
              </details>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
