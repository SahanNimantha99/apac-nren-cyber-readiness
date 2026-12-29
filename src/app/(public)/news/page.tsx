
import Link from "next/link";
import { Newspaper } from "lucide-react";
import { FeaturedNews, NewsCard, type NewsItem } from "@/components/news";
import { PublicPageHeader } from "@/components/PublicPageHeader";
import {
  countCybersecurityNews,
  cybersecurityNewsBySiteDay,
  projectUpdates,
} from "./queries";

export const metadata = { title: "News and updates" };

const pageSize = 12;

const dayLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
});

function DayGroups({ posts }: { posts: NewsItem[] }) {
  const groups = new Map<string, NewsItem[]>();
  for (const post of posts) {
    const day = post.publishedAt.toISOString().slice(0, 10);
    const group = groups.get(day);
    if (group) group.push(post);
    else groups.set(day, [post]);
  }
  return <div className="space-y-10">
    {Array.from(groups, ([day, stories]) => (
      <section key={day} aria-labelledby={`day-${day}`}>
        <h2 id={`day-${day}`} className="mb-4 text-xl font-semibold tracking-tight">
          <time dateTime={day}>{dayLabel.format(stories[0].publishedAt)}</time>
        </h2>
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {stories.map(post => <li key={post.id}><NewsCard post={post} /></li>)}
        </ul>
      </section>
    ))}
  </div>;
}

export default async function News({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; page?: string }>;
}) {
  const params = await searchParams;
  const cyber = params.tab === "cybersecurity";
  const total = cyber ? await countCybersecurityNews() : 0;
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const requested = Number(params.page);
  const page =
    Number.isSafeInteger(requested) && requested > 0
      ? Math.min(requested, lastPage)
      : 1;

  const posts = cyber
    ? await cybersecurityNewsBySiteDay(pageSize, (page - 1) * pageSize)
    : await projectUpdates();

  const [latest, ...rest] = posts;

  return (
    <>
      <PublicPageHeader
        image="banner-soc"
        eyebrow="News"
        title="News and updates"
        intro="Project milestones, benchmark results and cybersecurity news for the research and education community."
      />

      <div className="container-page py-10 sm:py-12">
        <nav
          aria-label="News sections"
          className="mb-8 flex flex-wrap gap-2"
        >
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/news"
            aria-current={cyber ? undefined : "page"}
            className={cyber ? "btn-secondary" : "btn-primary"}
          >
            Project Updates
          </a>

          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/news?tab=cybersecurity"
            aria-current={cyber ? "page" : undefined}
            className={cyber ? "btn-primary" : "btn-secondary"}
          >
            Cybersecurity News
          </a>
        </nav>

        {!latest ? (
          <div className="card mx-auto max-w-xl py-12 text-center">
            <Newspaper
              className="mx-auto h-10 w-10 text-muted"
              aria-hidden
            />
            <p className="mt-4 font-semibold">
              {cyber
                ? "No cybersecurity news yet"
                : "No project updates yet"}
            </p>
            <p className="mt-1 text-sm text-muted">
              {cyber
                ? "Reviewed articles will appear here after publication."
                : "Updates on the benchmark will appear here."}
            </p>
          </div>
        ) : cyber ? (
          <section aria-label="Cybersecurity News">
            <DayGroups posts={posts} />

            {lastPage > 1 && (
              <nav
                aria-label="Cybersecurity news pagination"
                className="mt-6 flex flex-wrap items-center gap-4 text-sm"
              >
                {page > 1 && (
                  <Link
                    href={{
                      pathname: "/news",
                      query: {
                        tab: "cybersecurity",
                        page: page - 1,
                      },
                    }}
                    rel="prev"
                    className="btn-secondary"
                  >
                    Previous
                  </Link>
                )}

                <span className="text-muted">
                  Page {page} of {lastPage}
                </span>

                {page < lastPage && (
                  <Link
                    href={{
                      pathname: "/news",
                      query: {
                        tab: "cybersecurity",
                        page: page + 1,
                      },
                    }}
                    rel="next"
                    className="btn-secondary"
                  >
                    Next
                  </Link>
                )}
              </nav>
            )}
          </section>
        ) : (
          <>
            <FeaturedNews post={latest} />

            {rest.length > 0 && (
              <section
                aria-labelledby="earlier-heading"
                className="mt-12"
              >
                <div className="flex items-baseline justify-between gap-4">
                  <h2 id="earlier-heading" className="h2">
                    Earlier updates
                  </h2>
                  <p className="text-sm text-muted">
                    {posts.length} posts
                  </p>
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
            <p className="font-semibold">
              Is your NREN part of the benchmark?
            </p>
            <p className="mt-1 text-sm text-muted">
              Request portal access to update your readiness each year.
            </p>
          </div>

          <Link
            href="/portal/signup"
            className="btn-primary shrink-0"
          >
            Request portal access
          </Link>
        </div>
      </div>
    </>
  );
}
