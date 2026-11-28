import { randomUUID } from "node:crypto";
import { ToolRequestLink } from "@/components/ToolRequestLink";
import Link from "next/link";
import { ArrowRight, Clock, Download, ExternalLink, FileText, Gauge, Lock, Package, ShieldCheck } from "lucide-react";
import { PublicPageHeader } from "@/components/PublicPageHeader";
import { db } from "@/lib/db";
import { DOMAINS } from "@/lib/framework-data";
import { isRegistryCheckerTool } from "@/lib/tool-kind";

export const metadata = {
  title: "Tools and resources",
  description: "Free self-assessment tools, the offline toolkit and the reports of the APAC NREN Cybersecurity Readiness Benchmark.",
};

type Tool = Awaited<ReturnType<typeof db.tool.findMany>>[number];

const shortDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** The button for a tool: Start / Open / Download when it has a link, otherwise a quiet "Coming soon". */
function ToolAction({ t, primary = false }: { t: Tool; primary?: boolean }) {
  if (!t.url) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-line-strong px-3 py-1.5 text-sm font-medium text-muted">
        <Clock className="h-4 w-4" aria-hidden /> Coming soon
      </span>
    );
  }
  const checker = isRegistryCheckerTool(t);
  const internal = t.url.startsWith("/self-assessment") || checker;
  const external = t.url.startsWith("http");
  const Icon = internal ? ArrowRight : external ? ExternalLink : Download;
  return (
    <ToolRequestLink href={`/tools/${t.slug}/download?request=${randomUUID()}`} className={primary ? "btn-primary" : "btn-secondary"}>
      {checker ? "Open checker" : internal ? "Start now" : external ? "Open" : "Download"} <Icon className="h-4 w-4" aria-hidden />
    </ToolRequestLink>
  );
}

/** Format · version · licence · date, as small chips. */
function ToolMeta({ t }: { t: Tool }) {
  const items = [t.format, `v${t.version}`, t.licence, t.url ? `Released ${shortDate(t.releasedAt)}` : `Expected ${shortDate(t.releasedAt)}`];
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Details">
      {items.map((x) => (
        <li key={x} className="rounded-md bg-sunken px-2 py-0.5 text-xs font-medium text-muted">{x}</li>
      ))}
    </ul>
  );
}

function SectionHeading({ eyebrow, title, intro }: { eyebrow: string; title: string; intro: string }) {
  return (
    <div className="max-w-3xl">
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="h2 mt-2">{title}</h2>
      <p className="mt-2 text-muted">{intro}</p>
    </div>
  );
}

export default async function Tools() {
  const tools = await db.tool.findMany({ where: { published: true }, orderBy: [{ sortOrder: "asc" }, { title: "asc" }] });
  const online = tools.filter((t) => t.category === "online");
  const toolkit = tools.filter((t) => t.category === "toolkit");
  const bundle = toolkit.find((t) => t.sortOrder === 0);
  const numbered = toolkit.filter((t) => t !== bundle);
  const reports = tools.filter((t) => t.category !== "online" && t.category !== "toolkit");

  return (
    <>
      <PublicPageHeader
        image="banner-cloud"
        eyebrow="Open resources"
        title="Tools and resources"
        intro="Free tools and reports from the project, published under open licences. Use them to check and improve your NREN's readiness, online or on your own computer."
      />

      <div className="container-page space-y-16 py-10 sm:py-12">
        {/* ---------- Online ---------- */}
        {online.map((t) => (
          <section key={t.id} aria-labelledby={`tool-${t.slug}`} className="card relative grid overflow-hidden p-0 lg:grid-cols-[1fr_280px]">
            <div className="p-6 sm:p-8">
              <p className="eyebrow">Try it online</p>
              <h2 id={`tool-${t.slug}`} className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{t.title}</h2>
              <p className="mt-3 max-w-2xl text-muted">{t.purpose}</p>
              <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <li className="inline-flex items-center gap-2"><Gauge className="h-4 w-4 text-brand" aria-hidden /> {isRegistryCheckerTool(t) ? "8 public-record checks" : "19 questions, 7 domains"}</li>
                <li className="inline-flex items-center gap-2"><Clock className="h-4 w-4 text-brand" aria-hidden /> {isRegistryCheckerTool(t) ? "Usually a few minutes" : "About 15 minutes"}</li>
                <li className="inline-flex items-center gap-2"><Lock className="h-4 w-4 text-brand" aria-hidden /> {isRegistryCheckerTool(t) ? "Temporary reports for download" : "Nothing is stored"}</li>
              </ul>
              <div className="mt-6 flex flex-wrap items-center gap-4">
                <ToolAction t={t} primary />
                <ToolMeta t={t} />
              </div>
            </div>
            <div className="relative hidden items-center justify-center bg-gradient-to-br from-brand to-brand-2 lg:flex" aria-hidden>
              <div className="grid-pattern absolute inset-0 opacity-30" />
              <div className="relative rounded-2xl bg-paper/15 p-8 text-brand-ink">
                <ShieldCheck className="h-20 w-20" strokeWidth={1.4} />
              </div>
            </div>
          </section>
        ))}

        {/* ---------- Toolkit ---------- */}
        {toolkit.length > 0 && (
          <section aria-labelledby="toolkit-heading">
            <SectionHeading
              eyebrow="Offline toolkit"
              title="Self-assessment toolkit"
              intro="Run the full assessment on your own computer. Every tool is built from the same 19 benchmark questions, so the workbook, checklist and improvement guide agree with each other and with this website. Nothing is sent anywhere."
            />
            {bundle && (
              <div className="card mt-6 flex flex-col gap-4 bg-brand-soft sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand text-brand-ink">
                    <Package className="h-5 w-5" aria-hidden />
                  </span>
                  <div>
                    <h3 className="font-semibold">{bundle.title}</h3>
                    <p className="mt-0.5 text-sm text-muted">{bundle.purpose}</p>
                  </div>
                </div>
                <ToolAction t={bundle} primary />
              </div>
            )}
            <ol className="mt-6 grid gap-5 md:grid-cols-2">
              {numbered.map((t) => {
                const domain = DOMAINS.find((d) => d.key === t.domainKey);
                return (
                  <li key={t.id} className="card card-hover flex flex-col">
                    <div className="flex items-start gap-4">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-brand/30 bg-brand-soft text-sm font-bold text-brand" aria-hidden>
                        {t.sortOrder}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted">Tool {t.sortOrder}</p>
                        <h3 className="mt-0.5 text-lg font-semibold leading-snug">{t.title}</h3>
                      </div>
                      {domain && <span className="pill shrink-0 bg-brand-soft text-brand">{domain.name}</span>}
                    </div>
                    <p className="mt-3 flex-1 text-sm leading-relaxed text-muted">{t.purpose}</p>
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                      <ToolMeta t={t} />
                      <ToolAction t={t} />
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {/* ---------- Reports ---------- */}
        {reports.length > 0 && (
          <section aria-labelledby="reports-heading">
            <SectionHeading
              eyebrow="Publications"
              title="Reports and frameworks"
              intro="The benchmark itself, the resilience framework, the method behind the technical checks, and the project's findings."
            />
            <ul className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {reports.map((t) => (
                <li key={t.id} className="card card-hover flex flex-col">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-sunken text-muted">
                    <FileText className="h-5 w-5" aria-hidden />
                  </span>
                  <h3 className="mt-4 font-semibold leading-snug">{t.title}</h3>
                  <p className="mt-2 flex-1 text-sm text-muted">{t.purpose}</p>
                  <div className="mt-5 space-y-3 border-t border-line pt-4">
                    <ToolMeta t={t} />
                    <ToolAction t={t} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="text-sm text-muted">
          Documents are licensed CC BY 4.0 and code MIT, unless stated otherwise. Want to know how scores are worked out?{" "}
          <Link href="/framework" className="font-semibold text-brand hover:underline">Read the framework and method</Link>.
        </p>
      </div>
    </>
  );
}
