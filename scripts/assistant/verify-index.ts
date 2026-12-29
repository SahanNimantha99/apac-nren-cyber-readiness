// CI/image smoke check only. Read the shipped corpus and compare indexed records.
import assert from "node:assert/strict";
import docs from "./corpus.json";
import { db } from "../../src/lib/db";

async function verify() {
  assert.ok(docs.length > 0, "Public corpus must not be empty.");
  let sections = 0;
  for (const { sections: expected, ...doc } of docs) {
    const actual = await db.aiDocument.findUniqueOrThrow({
      where: { id: doc.id },
      include: { sections: true },
    });
    assert.equal(actual.hash, doc.hash);
    assert.equal(actual.title, doc.title);
    assert.equal(actual.url, doc.url);
    assert.equal(actual.sections.length, expected.length);
    const byId = new Map(actual.sections.map((section) => [section.id, section]));
    expected.forEach((section, i) => {
      const row = byId.get(doc.id + "-" + i);
      assert.ok(row, "Missing indexed section.");
      assert.equal(row.label, section.label);
      assert.equal(row.body, section.body);
    });
    sections += expected.length;
  }
  const settings = await db.aiSettings.findUniqueOrThrow({ where: { id: 1 } });
  assert.equal(settings.enabled, false, "CI assistant must start disabled.");
  assert.equal(settings.publicEnabled, false, "CI public assistant must start disabled.");
  assert.ok(settings.freeKey === null && settings.paidKey === null, "CI must not contain stored provider keys.");
  console.info("Public corpus verified:", docs.length, "documents,", sections, "sections.");
}

verify()
  .catch((error) => {
    console.error("Public corpus verification failed:", error instanceof Error ? error.message : "Unknown error");
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
