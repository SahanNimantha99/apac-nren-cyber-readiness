/**
 * Import PUBLIC Tool records from a tracked manifest into the current database.
 * Usage: node scripts/tool-handoff-seed.mjs
 *
 * Only upserts by unique slug; intentionally does not touch existing download counters,
 * other Tool records, survey answers, or NREN data.
 */
import { PrismaClient } from '@prisma/client';
import nextEnv from '@next/env';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
nextEnv.loadEnvConfig(root); // Use the same .env / .env.local settings as the Next.js app.
const db = new PrismaClient();
const manifestPath = path.join(root, 'prisma', 'data', 'public-tools-handoff.json');

async function main() {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  if (!Array.isArray(manifest) || !manifest.length) throw new Error('Tool handoff manifest is empty or invalid.');
  const seen = new Set();
  const operations = [];
  for (const item of manifest) {
    if (!item.slug || seen.has(item.slug)) throw new Error('Missing or duplicated tool slug.');
    seen.add(item.slug);
    const releasedAt = new Date(item.releasedAt);
    if (Number.isNaN(releasedAt.valueOf())) throw new Error(`Invalid releasedAt for ${item.slug}`);
    if (typeof item.url !== 'string' || !item.url) throw new Error(`Missing download link for ${item.slug}`);
    if (item.url.startsWith('/tool-downloads/')) {
      const basename = item.url.slice('/tool-downloads/'.length);
      if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(basename)) throw new Error('Unsafe download filename.');
      const file = path.join(root, 'public', 'tool-downloads', basename);
      const info = await stat(file);
      if (!info.isFile()) throw new Error(`Missing tool file: ${file}`);
    } else if (!/^https?:\/\//i.test(item.url)) {
      throw new Error(`Unrecognized URL for ${item.slug}: ${item.url}`);
    }
    const values = {
      title: item.title,
      purpose: item.purpose,
      domainKey: item.domainKey ?? null,
      format: item.format,
      version: item.version,
      releasedAt,
      licence: item.licence,
      url: item.url,
      category: item.category ?? 'report',
      sortOrder: item.sortOrder ?? 0,
      published: item.published ?? true,
    };
    operations.push(db.tool.upsert({
      where: { slug: item.slug },
      update: values,
      create: { slug: item.slug, ...values },
    }));
  }
  // No database writes until every manifest entry and bundled file passes validation.
  await db.$transaction(operations);
  console.log(`Imported/updated ${manifest.length} tool listings. Existing download counts were preserved.`);
}

try { await main(); }
catch (err) { console.error('\nSEED FAILED:', err.message); process.exitCode = 1; }
finally { await db.$disconnect(); }
