import { db } from "@/lib/db";
import { DOMAINS } from "@/lib/framework-data";

export const metadata = { title: "Tools and resources" };

export default async function Tools() {
  const tools = await db.tool.findMany({ where: { published: true }, orderBy: { releasedAt: "desc" } });
  return (
    <div className="container-page py-12">
      <h1 className="h1">Tools and resources</h1>
      <p className="lead mt-2 max-w-3xl">
        Free tools and reports from the project, published under Creative Commons. Use them to check and improve your NREN&apos;s readiness.
      </p>
      <ul className="mt-8 grid gap-4 md:grid-cols-2">
        {tools.map((t) => {
          const domain = DOMAINS.find((d) => d.key === t.domainKey);
          return (
            <li key={t.id} className="card flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg font-semibold">{t.title}</h2>
                {domain && <span className="pill shrink-0 bg-brand-soft text-brand">{domain.name}</span>}
              </div>
              <p className="mt-1 text-muted">{t.purpose}</p>
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-muted">Format</dt>
                  <dd>{t.format}</dd>
                </div>
                <div>
                  <dt className="text-muted">Version</dt>
                  <dd>{t.version}</dd>
                </div>
                <div>
                  <dt className="text-muted">Released</dt>
                  <dd>{t.releasedAt.toLocaleDateString("en-GB", { dateStyle: "medium" })}</dd>
                </div>
                <div>
                  <dt className="text-muted">Licence</dt>
                  <dd>{t.licence}</dd>
                </div>
              </dl>
              <div className="mt-auto pt-4">
                {!t.url ? (
                  <span className="btn-secondary cursor-default text-muted">Coming soon</span>
                ) : (
                  <a href={`/tools/${t.slug}/download`} className="btn-primary" rel="noopener">
                    {t.url.startsWith("/self-assessment") ? "Start now" : t.url.startsWith("http") ? "Open" : "Download"}
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
