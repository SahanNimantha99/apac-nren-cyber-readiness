/**
 * Export selected PUBLIC Tool records and their uploaded files for Git.
 * Usage: node scripts/tool-handoff-export.mjs             (list available slugs)
 *        node scripts/tool-handoff-export.mjs slug-a slug-b ...
 *
 * Requires a running local database and @prisma/client from the main app.
 * Never reads data/private or user evidence outside storage / public.
 */
import { PrismaClient } from '@prisma/client';
import nextEnv from '@next/env';
import { readdir, writeFile, copyFile, mkdir, stat, realpath } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
nextEnv.loadEnvConfig(root); // Use the same .env / .env.local settings as the Next.js app.
const db = new PrismaClient();
const manifestPath = path.join(root, 'prisma', 'data', 'public-tools-handoff.json');
const destination = path.join(root, 'public', 'tool-downloads');
const storageRoot = path.join(root, 'storage');
const publicRoot = path.join(root, 'public');
const acceptedExtensions = new Set(['.pdf', '.xlsx', '.xls', '.csv', '.zip', '.docx', '.pptx', '.txt', '.json']);

function assertSlug(slug) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(slug)) {
    throw new Error(`Unsafe slug: ${slug}`);
  }
}

function inside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel));
}

async function existingRegularFile(file, allowedRoot) {
  try {
    if (!inside(allowedRoot, file)) return false;
    const actual = await realpath(file);
    if (!inside(allowedRoot, actual)) return false;
    return (await stat(actual)).isFile();
  } catch {
    return false;
  }
}

async function findNamedFiles(directory, basename, output = []) {
  try {
    for (const ent of await readdir(directory, { withFileTypes: true })) {
      const target = path.join(directory, ent.name);
      if (ent.isDirectory()) await findNamedFiles(target, basename, output);
      else if (ent.isFile() && ent.name === basename) output.push(target);
    }
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  return output;
}

async function locateUpload(originalUrl) {
  const cleanUrl = originalUrl.split(/[?#]/, 1)[0];
  let rel;
  try { rel = decodeURIComponent(cleanUrl).replace(/^\/+/, ''); }
  catch { throw new Error(`Invalid URL encoding: ${originalUrl}`); }
  if (!rel || rel.includes('\\') || rel.split('/').includes('..')) {
    throw new Error(`Unsafe local tool URL: ${originalUrl}`);
  }
  const filename = path.posix.basename(rel);
  const candidates = [
    path.join(publicRoot, ...rel.split('/')),
    path.join(storageRoot, ...rel.split('/')),
    path.join(storageRoot, ...rel.replace(/^files\//, '').split('/')),
    path.join(storageRoot, filename),
    path.join(storageRoot, 'tools', filename),
  ];
  for (const candidate of candidates) {
    const base = inside(publicRoot, candidate) ? publicRoot : storageRoot;
    if (await existingRegularFile(candidate, base)) return candidate;
  }
  const matches = (await findNamedFiles(storageRoot, filename))
    .filter(file => inside(storageRoot, file));
  if (matches.length === 1) return matches[0];
  throw new Error(
    `Cannot uniquely locate the file for ${originalUrl}. Found ${matches.length} filename matches. ` +
    `Inspect the Next.js /files download route to map the URL to its actual path in storage/.`
  );
}

async function main() {
  const requested = process.argv.slice(2);
  if (requested.length === 0) {
    const all = await db.tool.findMany({
      select: { slug: true, title: true, category: true, url: true, published: true },
      orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }],
    });
    console.table(all);
    console.log('\nTo export ONLY your four approved public resources, run:');
    console.log('node scripts/tool-handoff-export.mjs SLUG1 SLUG2 SLUG3 SLUG4');
    return;
  }
  if (new Set(requested).size !== requested.length) throw new Error('Each slug must appear once.');
  requested.forEach(assertSlug);
  const rows = await db.tool.findMany({ where: { slug: { in: requested } } });
  const bySlug = new Map(rows.map(row => [row.slug, row]));
  for (const slug of requested) if (!bySlug.has(slug)) throw new Error(`No Tool record found for slug: ${slug}`);
  const exports = [];
  // Resolve every source first. No guessing and no changing the database.
  for (const slug of requested) {
    const row = bySlug.get(slug);
    if (!row.published) console.warn(`WARNING: ${slug} is currently unpublished.`);
    if (!row.url) throw new Error(`${slug} has no download URL. Cannot package a working download.`);
    let sourceFile = null;
    let targetUrl = row.url;
    if (!/^https?:\/\//i.test(row.url)) {
      sourceFile = await locateUpload(row.url);
      const ext = path.extname(sourceFile).toLowerCase();
      if (!acceptedExtensions.has(ext)) throw new Error(`Unexpected extension for ${slug}: ${ext}`);
      const bytes = (await stat(sourceFile)).size;
      if (bytes > 50 * 1024 * 1024) {
        throw new Error(`${slug}: file exceeds 50 MiB. Review GitHub's size limits before committing.`);
      }
      targetUrl = `/tool-downloads/${slug}${ext}`;
    }
    exports.push({
      slug: row.slug,
      title: row.title,
      purpose: row.purpose,
      domainKey: row.domainKey,
      format: row.format,
      version: row.version,
      releasedAt: row.releasedAt.toISOString(),
      licence: row.licence,
      url: targetUrl,
      category: row.category,
      sortOrder: row.sortOrder,
      published: row.published,
      sourceFile,
    });
  }
  await mkdir(destination, { recursive: true });
  await mkdir(path.dirname(manifestPath), { recursive: true });
  for (const row of exports) {
    if (row.sourceFile) {
      const filename = path.posix.basename(row.url);
      await copyFile(row.sourceFile, path.join(destination, filename));
      console.log(`Copied ${row.sourceFile} -> public/tool-downloads/${filename}`);
    } else console.log(`External link retained: ${row.slug} -> ${row.url}`);
  }
  const manifest = exports.map(({ sourceFile, ...row }) => row);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`\nExported ${manifest.length} tool records to prisma/data/public-tools-handoff.json`);
  console.log('Review the files, then commit scripts/, public/tool-downloads/, prisma/data/public-tools-handoff.json');
  console.log('No records were changed in your database.');
}

try { await main(); }
catch (err) { console.error('\nEXPORT FAILED:', err.message); process.exitCode = 1; }
finally { await db.$disconnect(); }
