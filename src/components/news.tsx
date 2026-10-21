import Link from "next/link";
import { ArrowRight, CalendarDays, Clock, UserRound } from "lucide-react";

// Shared pieces for the News list, the article page and "More news".

export type NewsItem = { id: string; slug: string; title: string; body: string; author: string; publishedAt: Date };

/** About 200 words a minute, at least 1 minute. */
export function readingMinutes(body: string) {
  return Math.max(1, Math.round(body.trim().split(/\s+/).length / 200));
}

/** First paragraph of the post, used as the summary. */
export function excerpt(body: string) {
  return body.split(/\n\s*\n/).find((p) => p.trim())?.trim() ?? "";
}

export const longDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export function NewsMeta({ post, className = "" }: { post: NewsItem; className?: string }) {
  return (
    <p className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted ${className}`}>
      <span className="inline-flex items-center gap-1.5 font-medium text-ink">
        <UserRound className="h-4 w-4 text-muted" aria-hidden />
        <span><span className="sr-only">By </span>{post.author}</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <CalendarDays className="h-4 w-4" aria-hidden />
        <time dateTime={post.publishedAt.toISOString().slice(0, 10)}>{longDate(post.publishedAt)}</time>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Clock className="h-4 w-4" aria-hidden />
        {readingMinutes(post.body)} min read
      </span>
    </p>
  );
}

/** Large card for the most recent post: a date panel beside the summary. */
export function FeaturedNews({ post }: { post: NewsItem }) {
  const d = post.publishedAt;
  return (
    <article className="card card-hover group relative grid overflow-hidden p-0 md:grid-cols-[220px_1fr]">
      <div className="relative flex flex-row items-center gap-4 bg-gradient-to-br from-brand to-brand-2 px-6 py-5 text-brand-ink md:flex-col md:items-start md:justify-between md:py-8">
        <div className="grid-pattern absolute inset-0 opacity-30" aria-hidden />
        <span className="relative rounded-full bg-paper/20 px-3 py-1 text-xs font-semibold uppercase tracking-wider">Latest</span>
        <p className="relative leading-none">
          <span className="block text-5xl font-extrabold tabular-nums md:text-6xl">{d.getDate()}</span>
          <span className="mt-2 block text-sm font-semibold uppercase tracking-wider opacity-90">
            {d.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
          </span>
        </p>
      </div>
      <div className="p-6 sm:p-8">
        <NewsMeta post={post} />
        <h2 className="mt-3 text-2xl font-bold tracking-tight text-balance sm:text-3xl">
          <Link href={`/news/${post.slug}`} className="after:absolute after:inset-0 group-hover:text-brand">
            {post.title}
          </Link>
        </h2>
        <p className="mt-3 line-clamp-3 text-muted">{excerpt(post.body)}</p>
        <p className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-brand">
          Read the full story <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden />
        </p>
      </div>
    </article>
  );
}

/** Standard card in the news grid. The whole card is clickable. */
export function NewsCard({ post }: { post: NewsItem }) {
  return (
    <article className="card card-hover group relative flex h-full flex-col">
      <NewsMeta post={post} />
      <h3 className="mt-3 text-lg font-semibold leading-snug">
        <Link href={`/news/${post.slug}`} className="after:absolute after:inset-0 group-hover:text-brand">
          {post.title}
        </Link>
      </h3>
      <p className="mt-2 line-clamp-3 flex-1 text-sm text-muted">{excerpt(post.body)}</p>
      <p className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand">
        Read more <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden />
      </p>
    </article>
  );
}
