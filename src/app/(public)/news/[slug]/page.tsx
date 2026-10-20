import Link from "next/link";
import { notFound } from "next/navigation";
import { Paragraphs } from "@/components/Paragraphs";
import { db } from "@/lib/db";

export default async function NewsPost({ params }: { params: Promise<{ slug: string }> }) {
  const post = await db.newsPost.findUnique({ where: { slug: (await params).slug } });
  if (!post || !post.published) notFound();
  return (
    <article className="container-page max-w-3xl py-12">
      <Link href="/news" className="text-sm text-muted hover:underline">← All news</Link>
      <h1 className="h1 mt-3">{post.title}</h1>
      <p className="mt-2 text-sm text-muted">{post.publishedAt.toLocaleDateString("en-GB", { dateStyle: "long" })}</p>
      <div className="mt-6 text-lg">
        <Paragraphs text={post.body} />
      </div>
    </article>
  );
}
