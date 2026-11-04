import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();
async function main() {
  const data = {
    category: 'online', sortOrder: 1, title: 'Public Registry Checker',
    purpose: 'Check eight public security records, search team aliases, review findings and download a detailed report. Public lookups only; no system scans.',
    format: 'Web tool', version: '1.0.0', licence: 'MIT',
    url: '/registry-checker', published: true, releasedAt: new Date('2026-11-01'),
  };
  await db.tool.upsert({where:{slug:'public-registry-checker'},update:data,create:{slug:'public-registry-checker',...data}});
  console.log('Registry checker tool now links to /registry-checker');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
