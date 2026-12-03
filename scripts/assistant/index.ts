import { db } from "../../src/lib/db";
import docs from "./corpus.json";
async function index() {
  for (const { sections, ...doc } of docs) {
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(8230187)`;
      const existing = await tx.aiDocument.findUnique({
        where: { id: doc.id },
      });
      await tx.aiDocument.upsert({
        where: { id: doc.id },
        create: doc,
        update: { ...doc, indexedAt: new Date() },
      });
      await tx.aiSection.deleteMany({ where: { documentId: doc.id } });
      await tx.aiSection.createMany({
        data: sections.map((s, i) => ({
          ...s,
          id: doc.id + "-" + i,
          documentId: doc.id,
        })),
      });
      console.info(
        doc.id,
        sections.length,
        existing ? "re-indexed" : "indexed",
      );
    });
  }
  await db.auditLog.create({
    data: { action: "AI_INDEX", detail: "Public corpus indexed successfully." },
  });
}
index()
  .catch(async () => {
    await db.auditLog
      .create({
        data: {
          action: "AI_INDEX",
          detail:
            "Indexing failed. Verify the migration and the public corpus.",
        },
      })
      .catch(() => {});
    console.error(
      "Indexing failed. The affected document retained its prior index.",
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
