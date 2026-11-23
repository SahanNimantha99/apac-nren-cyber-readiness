import { readFile } from "node:fs/promises";
import { db } from "../src/lib/db";
import { collect } from "../src/lib/security-news/collector";
import { flushNewsMail } from "../src/lib/security-news/delivery";
import { parseFeed } from "../src/lib/security-news/feed";

async function main() {
  if (process.argv.includes("--sample")) {
    const xml = await readFile("tests/fixtures/security-news.xml", "utf8");
    console.log(
      JSON.stringify(
        await parseFeed(xml, new Date("2026-11-20T12:00:00Z"), 7),
        null,
        2,
      ),
    );
    return;
  }
  const run = await collect();
  if (run) console.log("News collection", run.status, "added", run.added);
  await flushNewsMail();
}
main()
  .catch(() => {
    console.error(
      "News worker failed. Check collection history and database availability.",
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
