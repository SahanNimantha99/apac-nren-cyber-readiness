import Link from "next/link";
import { db } from "@/lib/db";

export const metadata = { title: "News and updates" };

export default async function News() {
  const posts = await db.newsPost.findMany({ where: { published: true }, orderBy: { publishedAt: "desc" } });
  return (
    <div className="container-page max-w-3xl py-12">
      <h1 className="h1">News and updates</h1>
      <ul className="mt-8 divide-y divide-line">
        {posts.map((p) => (
          <li key={p.id} className="py-5">
            <p className="text-sm text-muted">{p.publishedAt.toLocaleDateString("en-GB", { dateStyle: "long" })}</p>
            <h2 className="mt-1 text-lg font-semibold">
              <Link href={`/news/${p.slug}`} className="hover:underline">{p.title}</Link>
            </h2>
            <p className="mt-1 line-clamp-2 text-muted">{p.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
