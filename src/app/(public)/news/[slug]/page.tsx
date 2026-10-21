import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { NewsCard, NewsMeta, excerpt } from "@/components/news";
import { db } from "@/lib/db";

type Params = { params: Promise<{ slug: string }> };

async function findPost(slug: string) {
  const post = await db.newsPost.findUnique({ where: { slug } });
  return post?.published ? post : null;
}

export async function generateMetadata({ params }: Params) {
  const post = await findPost((await params).slug);
  return post ? { title: post.title, description: excerpt(post.body).slice(0, 160) } : { title: "News" };
}

export default async function NewsPost({ params }: Params) {
  const post = await findPost((await params).slug);
  if (!post) notFound();
  const more = await db.newsPost.findMany({
    where: { published: true, id: { not: post.id } },
    orderBy: { publishedAt: "desc" },
    take: 3,
  });
  const paragraphs = post.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

  return (
    <>
      <section className="hero-bg relative overflow-hidden border-b border-line">
        <div className="grid-pattern absolute inset-0 opacity-70" aria-hidden />
        <div className="container-page relative max-w-3xl py-12 sm:py-16">
          <nav aria-label="Breadcrumb" className="text-sm">
            <Link href="/news" className="inline-flex items-center gap-1.5 font-medium text-brand hover:underline">
              <ArrowLeft className="h-4 w-4" aria-hidden /> All news
            </Link>
          </nav>
          <h1 className="h1 mt-5">{post.title}</h1>
          <NewsMeta post={post} className="mt-4" />
        </div>
      </section>

      <article className="container-page max-w-3xl py-10 sm:py-12">
        {paragraphs.map((p, i) => (
          <p
            key={i}
            className={`whitespace-pre-line ${i === 0 ? "text-xl leading-relaxed text-ink" : "mt-5 text-lg leading-8 text-ink/90"}`}
          >
            {p}
          </p>
        ))}
        <div className="mt-10 border-t border-line pt-6">
          <Link href="/news" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back to all news
          </Link>
        </div>
      </article>

      {more.length > 0 && (
        <section aria-labelledby="more-heading" className="border-t border-line">
          <div className="container-page pt-12">
            <h2 id="more-heading" className="h2">More news</h2>
            <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {more.map((p) => (
                <li key={p.id}>
                  <NewsCard post={p} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}
