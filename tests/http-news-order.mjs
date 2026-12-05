// Exercise the rendered public and administrator lists against disposable PostgreSQL.
import assert from "node:assert/strict";
import { fixture } from "./tool-analytics-fixture.mjs";
const f = await fixture(),
  posts = [];
const prefix = "Ordering-" + f.marker + "-";
const run = await f.db.newsRun.create({
  data: { status: "SUCCESS", trigger: "ordering-test" },
});
const source = await f.db.newsSource.findFirstOrThrow();
const labels = async (path, token) => {
  const response = await f.request(path, token);
  assert.equal(response.status, 200);
  const html = (await response.text()).replace(
    /<script\b[^>]*>[\s\S]*?<\/script>/gi,
    "",
  );
  // Read only rendered headings, without inspecting serialized server state.
  return [...html.matchAll(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi)].flatMap(
    (m) =>
      [...m[1].matchAll(new RegExp(prefix + "(\\d{2})", "g"))].map((v) => v[1]),
  );
};
try {
  const admin = await f.account("ADMIN");
  for (let i = 0; i < 22; i++) {
    const suffix = String(i).padStart(2, "0"),
      title = prefix + suffix;
    const id = f.marker + suffix;
    const publishedAt = new Date(Date.UTC(2090, 0, 1, 0, i === 21 ? 20 : i));
    const collectedAt = new Date(Date.UTC(2091, 0, 1, 0, (i * 7) % 23));
    const post = await f.db.newsPost.create({
      data: {
        id,
        slug: id,
        title,
        body: "Local ordering fixture.",
        publishedAt: new Date(Date.UTC(2092, 0, i < 3 ? 2 : 1, 0, 22-i)),
      },
    });
    posts.push(post.id);
    await f.db.newsCandidate.create({
      data: {
        id,
        runId: run.id,
        sourceId: source.id,
        status: "APPROVED",
        publisher: source.name,
        originalUrl: "https://example.org/" + id,
        urlKey: id,
        titleKey: id,
        title,
        originalTitle: title,
        summary: "Fixture.",
        originalSummary: "Fixture.",
        image: "/images/site/banner-ai.webp",
        category: "Research",
        publishedAt,
        collectedAt,
        postId: id,
      },
    });
  }
  const desc = Array.from({ length: 22 }, (_, i) =>
    String(21 - i).padStart(2, "0"),
  );
  const bySiteDay = ["02", "01", "00", ...desc.filter(suffix => Number(suffix) >= 3)];
  for (const [page, days] of [[1, ["2092-01-02","2092-01-01"]], [2, ["2092-01-01"]]]) {
    const html = await (await f.request("/news?tab=cybersecurity&page="+page)).text();
    const headings = [...html.matchAll(/<h2 id="day-(2092-01-\d{2})"/g)].map(match=>match[1]);
    assert.deepEqual(headings,days);
  }
  assert.deepEqual(await labels("/"), desc.slice(0, 3));
  assert.deepEqual(await labels("/news?tab=cybersecurity"), bySiteDay.slice(0, 12));
  assert.deepEqual(
    await labels("/news?tab=cybersecurity&page=2"),
    bySiteDay.slice(12),
  );
  assert.deepEqual(await labels("/news"), []);
  const adminOrder = ["20", "21", ...desc.slice(2)];
  const queue =
    "/portal/admin/news?status=APPROVED&category=Research&q=" + prefix;
  assert.deepEqual(await labels(queue, admin.token), adminOrder.slice(0, 20));
  assert.deepEqual(
    await labels(queue + "&page=2", admin.token),
    adminOrder.slice(20),
  );
  const asc = [...desc].reverse();
  const collectedAsc = [...asc].sort(
    (a, b) => ((Number(a) * 7) % 23) - ((Number(b) * 7) % 23),
  );
  for (const [sort, order] of Object.entries({
    "published-desc": adminOrder,
    "published-asc": asc,
    "collected-desc": [...collectedAsc].reverse(),
    "collected-asc": collectedAsc,
    invalid: adminOrder,
  })) {
    for (const page of [1, 2])
      assert.deepEqual(
        await labels(queue + "&sort=" + sort + "&page=" + page, admin.token),
        order.slice((page - 1) * 20, page * 20),
      );
    assert.deepEqual(
      await labels("/news?tab=cybersecurity&sort=" + sort),
      bySiteDay.slice(0, 12),
    );
  }
  console.log(
    "PASS publication chronology, ties, inverse collection and approval order, homepage, public pagination, filtered and searched admin pages",
  );
} finally {
  await f.db.newsCandidate.deleteMany({ where: { runId: run.id } });
  await f.db.newsPost.deleteMany({ where: { id: { in: posts } } });
  await f.db.newsRun.delete({ where: { id: run.id } });
  await f.close();
}
