import assert from "node:assert/strict";
import type { Prisma } from "@prisma/client";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CuratedStoryBody, NewsCard, type NewsItem } from "../src/components/news";

const announcement: NewsItem = {
  id: "item", slug: "item", title: "Example <headline>", body: "An editorial summary.",
  publishedAt: new Date("2026-11-21T12:00:00Z"), author: "Project team",
};

test("project update keeps its byline, publication date and news link", () => {
  const html = renderToStaticMarkup(createElement(NewsCard, { post: announcement }));
  assert.match(html, /Project team/);
  assert.match(html, /21 November 2026/);
  assert.match(html, /href="\/news\/item"/);
  assert.doesNotMatch(html, /<img/);
});

test("curated card displays the source's date, publisher, category, summary and local image", () => {
  const post = {
    ...announcement,
    candidate: {
      publisher: "Example CERT", category: "Research security", image: "/images/site/banner-soc.webp",
      publishedAt: new Date("2026-11-17T12:00:00Z"), originalUrl: "https://example.org/report",
    },
  };
  const html = renderToStaticMarkup(createElement(NewsCard, { post }));
  for (const expected of ["Example CERT", "Research security", "17 November 2026", "banner-soc.webp", "An editorial summary.", "Example &lt;headline&gt;"]) {
    assert.ok(html.includes(expected), expected);
  }
  assert.doesNotMatch(html, /Project team|21 November|example.org/);
});

test("cybersecurity pagination keeps the active tab and confines the database query to that page", async (t) => {
  // tsx uses the classic JSX transform with the project's Next.js tsconfig.
  // The Next compiler supplies React automatically in the actual application.
  const react = await import("react");
  const previous = Object.getOwnPropertyDescriptor(globalThis, "React");
  Object.defineProperty(globalThis, "React", { value: react, configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "React", previous);
    else Reflect.deleteProperty(globalThis, "React");
  });
  const count = t.mock.fn(async (args: Prisma.NewsPostCountArgs) => args.where ? 25 : 0);
  const list = t.mock.fn(async (args: Prisma.NewsPostFindManyArgs) => args.where ? [announcement] : []);
  const raw = t.mock.fn(async (_sql: TemplateStringsArray, _take: number, _skip: number) => [{
    ...announcement, publisher: "Example CERT", category: "Research", image: "/images/site/banner-soc.webp",
    originalUrl: "https://example.org/report", sourcePublishedAt: new Date("2026-11-17T12:00:00Z"),
  }]);
  const previousDb = Object.getOwnPropertyDescriptor(globalThis, "prisma");
  Object.defineProperty(globalThis, "prisma", { value: { $queryRaw: raw, newsPost: { count, findMany: list } }, configurable: true, writable: true });
  t.after(() => {
    if (previousDb) Object.defineProperty(globalThis, "prisma", previousDb);
    else Reflect.deleteProperty(globalThis, "prisma");
  });
  const page = (await import("../src/app/(public)/news/page")).default;
  const html = renderToStaticMarkup(await page({ searchParams: Promise.resolve({ tab: "cybersecurity", page: "2" }) }));
  assert.match(html, /Page 2 of 3/);
  assert.match(html, /href="\/news\?tab=cybersecurity&amp;page=1"/);
  assert.match(html, /href="\/news\?tab=cybersecurity&amp;page=3"/);
  assert.match(html, /<a[^>]*aria-current="page"[^>]*>Cybersecurity News<\/a>/);
  assert.deepEqual(count.mock.calls[0].arguments[0]?.where, { published: true, candidate: { is: { status: "APPROVED" } } });
  assert.deepEqual(raw.mock.calls[0].arguments.slice(1), [12, 12]);
  assert.match(html, /<time dateTime="2026-11-21">21 November 2026<\/time>/i);
  assert.match(html, /17 November 2026/);

  const manual = renderToStaticMarkup(await page({ searchParams: Promise.resolve({}) }));
  assert.match(manual, /<a[^>]*aria-current="page"[^>]*>Project Updates<\/a>/);
  assert.doesNotMatch(manual, /Cybersecurity news pagination/);
  assert.equal(count.mock.callCount(), 1);
  assert.equal(list.mock.calls[0].arguments[0]?.where?.candidate, null);
});

test("public article and moderation preview share reporting attribution and safe event links", () => {
  const source = {
    publisher: "Example CERT", category: "Research", image: "https://image.example.invalid/tracker",
    publishedAt: new Date("2026-11-17T12:00:00Z"), originalUrl: "https://example.org/advisory",
  };
  const html = renderToStaticMarkup(createElement(CuratedStoryBody, {
    source, summary: "Our researchers confirmed the finding. <script> is displayed as text.",
    event: { title: "Security workshop", speaker: "Jamie", date: "17 November 2026", time: "09:00 UTC",
      location: "Online", registrationUrl: "https://example.org/workshop" },
  }));
  assert.match(html, /From the reporting of Example CERT/);
  assert.match(html, /09:00 UTC/);
  assert.match(html, /href="https:\/\/example.org\/workshop"/);
  assert.match(html, /href="https:\/\/example.org\/advisory"/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>|image.example.invalid/);
});
