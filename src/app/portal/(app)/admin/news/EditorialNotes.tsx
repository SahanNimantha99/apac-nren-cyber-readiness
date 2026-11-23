import { db } from "@/lib/db";
import { summaryWarnings } from "@/lib/security-news/feed";

type Row = { summary: string; similarIds: string[]; relatedIds: string[]; tags: string[] };
export async function relatedTitles(rows: Row[]) {
  const ids = [...new Set(rows.flatMap(row => [...row.similarIds, ...row.relatedIds]))];
  const items = ids.length ? await db.newsCandidate.findMany({
    where: { id: { in: ids } }, select: { id: true, title: true, publisher: true },
  }) : [];
  return new Map(items.map(row => [row.id, row.title + " · " + row.publisher]));
}
export function EditorialNotes({ row, matches }: { row: Row; matches: Map<string, string> }) {
  const warnings = summaryWarnings(row.summary);
  const duplicates = row.similarIds.map(id => matches.get(id)).filter(Boolean);
  const related = row.relatedIds.map(id => matches.get(id)).filter(Boolean);
  if (!warnings.length && !duplicates.length && !related.length && !row.tags.length) return null;
  return <div className="mt-3 space-y-2 border-l-2 border-line pl-3 text-sm">
    {warnings.length > 0 && <div><strong>Editorial review</strong><ul className="list-inside list-disc">{warnings.map(w => <li key={w}>{w}</li>)}</ul></div>}
    {duplicates.length > 0 && <div><strong>Potential duplicates</strong><ul className="list-inside list-disc">{duplicates.map((v, i) => <li key={i}>{v}</li>)}</ul></div>}
    {related.length > 0 && <div><strong>Related coverage</strong><ul className="list-inside list-disc">{related.map((v, i) => <li key={i}>{v}</li>)}</ul></div>}
    {row.tags.length > 0 && <p className="text-muted">Relevance · {row.tags.join(" · ")}</p>}
  </div>;
}
