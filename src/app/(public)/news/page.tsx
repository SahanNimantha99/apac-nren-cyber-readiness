import Link from "next/link";
import { Newspaper } from "lucide-react";
import { FeaturedNews, NewsCard } from "@/components/news";
import { PublicPageHeader } from "@/components/PublicPageHeader";
import { db } from "@/lib/db";

export const metadata = { title: "News and updates" };

export default async function News() {
  const posts = await db.newsPost.findMany({ where: { published: true }, orderBy: { publishedAt: "desc" } });
  const [latest, ...rest] = posts;

  return (
    <>
      <PublicPageHeader
        image="banner-soc"
        eyebrow="News"
        title="News and updates"
        intro="Project milestones, events and published results from the APAC NREN Cybersecurity Readiness Benchmark."
      />
      <div className="container-page py-10 sm:py-12">
        {!latest ? (
          <div className="card mx-auto max-w-xl py-12 text-center">
            <Newspaper className="mx-auto h-10 w-10 text-muted" aria-hidden />
            <p className="mt-4 font-semibold">No news yet</p>
            <p className="mt-1 text-sm text-muted">Updates on the benchmark will appear here.</p>
          </div>
        ) : (
          <>
            <FeaturedNews post={latest} />
            {rest.length > 0 && (
              <section aria-labelledby="earlier-heading" className="mt-12">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 id="earlier-heading" className="h2">Earlier updates</h2>
                  <p className="text-sm text-muted">{posts.length} posts</p>
                </div>
                <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {rest.map((p) => (
                    <li key={p.id}>
                      <NewsCard post={p} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        <div className="card mt-12 flex flex-col items-start justify-between gap-4 bg-brand-soft sm:flex-row sm:items-center">
          <div>
            <p className="font-semibold">Is your NREN part of the benchmark?</p>
            <p className="mt-1 text-sm text-muted">Request portal access to update your readiness each year.</p>
          </div>
          <Link href="/portal/signup" className="btn-primary shrink-0">Request portal access</Link>
        </div>
      </div>
    </>
  );
}
