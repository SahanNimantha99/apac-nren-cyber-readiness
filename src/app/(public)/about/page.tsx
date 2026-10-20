import { PublicPageHeader } from "@/components/PublicPageHeader";
import { Paragraphs } from "@/components/Paragraphs";
import { db } from "@/lib/db";
import { publicIdentity } from "@/lib/public-data";

export const metadata = { title: "About the project" };

const TIMELINE = [
  { when: "2026 Q2", what: "Framework and survey designed; NRENs invited" },
  { when: "2026 Q3", what: "Survey, technical verification and interviews; Readiness Index presented at APAN62" },
  { when: "30 Nov 2026", what: "2026 baseline results, tools and website published (end of fellowship)" },
  { when: "2027", what: "First annual update round through the NREN portal" },
];

export default async function About() {
  const page = await db.page.findUnique({ where: { key: "about" } });
  const nrens = await db.nren.findMany({ where: { active: true, consent: { not: "HIDDEN" } }, orderBy: { name: "asc" } });
  const named = nrens.map(publicIdentity).filter((n) => n.named);
  const anonCount = nrens.length - named.length;

  return (
    <>
    <PublicPageHeader eyebrow="ISIF Asia Fellowship · APNIC Foundation" title={page?.title ?? "About the project"} />
    <div className="container-page py-10">
      <div className="grid gap-10 lg:grid-cols-[2fr_1fr]">
        <div className="max-w-prose text-lg">{page && <Paragraphs text={page.body} />}</div>
        <aside className="space-y-6">
          <div className="card">
            <h2 className="font-semibold">Funding</h2>
            <p className="mt-1 text-sm text-muted">
              Supported by the APNIC Foundation through the ISIF Asia Fellowship programme.
            </p>
          </div>
          <div className="card">
            <h2 className="font-semibold">Participating NRENs</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {named.map((n) => (
                <li key={n.publicSlug}>
                  {n.fullName} <span className="text-muted">({n.country})</span>
                </li>
              ))}
            </ul>
            {anonCount > 0 && (
              <p className="mt-2 text-sm text-muted">Plus {anonCount} NREN(s) taking part anonymously.</p>
            )}
          </div>
        </aside>
      </div>

      <h2 className="h2 mt-12">Timeline</h2>
      <ol className="mt-4 border-l-2 border-brand pl-6">
        {TIMELINE.map((t) => (
          <li key={t.when} className="relative mb-5">
            <span className="absolute -left-[33px] top-1 h-4 w-4 rounded-full border-2 border-brand bg-paper" />
            <p className="text-sm font-semibold text-brand">{t.when}</p>
            <p>{t.what}</p>
          </li>
        ))}
      </ol>
    </div>
    </>
  );
}
