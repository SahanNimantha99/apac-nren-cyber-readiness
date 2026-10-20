// Seeds the framework, the participating NRENs and their Phase 4 public
// technical-verification results, rounds, and public content.
//
// Contains PUBLIC data only. The confidential 2026 survey answers are NOT in
// this repository: load them with `npm run import:survey -- <responses.xlsx>`.
import { createHash } from "crypto";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import nrens from "./data/nrens-2026.json";
import { DOMAINS } from "../src/lib/framework-data";
import { DEFAULT_SCORING } from "../src/lib/scoring";

const db = new PrismaClient();

type CheckSeed = { result: string; signal: string | null; detail: string | null; evidence: string | null; checkedAt: string | null };

/** "NREN A", "NREN B"… assigned in a stable but non-alphabetical order, so a label does not reveal the name. */
function anonLabels(keys: string[]) {
  const order = [...keys].sort((a, b) => createHash("sha256").update("anon:" + a).digest("hex").localeCompare(createHash("sha256").update("anon:" + b).digest("hex")));
  const label = (i: number) => "NREN " + (i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26)));
  return new Map(order.map((k, i) => [k, label(i)]));
}

async function main() {
  // ---------- Framework: one question set per year ----------
  for (const [i, d] of DOMAINS.entries()) {
    const domain = await db.domain.upsert({
      where: { key: d.key },
      update: { name: d.name, description: d.description, order: i },
      create: { key: d.key, name: d.name, description: d.description, order: i },
    });
    for (const year of [2026, 2027]) {
      for (const [j, q] of d.questions.entries()) {
        await db.question.upsert({
          where: { code_year: { code: q.code, year } },
          update: {},
          create: { code: q.code, year, domainId: domain.id, text: q.text, help: q.help, checkKey: q.checkKey, order: j, options: JSON.stringify(q.options) },
        });
      }
    }
  }

  await db.setting.upsert({ where: { key: "scoring" }, update: {}, create: { key: "scoring", value: JSON.stringify(DEFAULT_SCORING) } });

  // ---------- Rounds ----------
  await db.round.upsert({
    where: { year: 2026 },
    update: {},
    create: {
      year: 2026,
      status: "CLOSED",
      isBaseline: true,
      notes: "2026 baseline: survey (July–October 2026) with technical verification and interviews. Preliminary until the Phase 4 analysis is final.",
    },
  });
  await db.round.upsert({ where: { year: 2027 }, update: {}, create: { year: 2027, status: "DRAFT" } });

  // ---------- NRENs and public technical verification ----------
  const labels = anonLabels(nrens.map((n) => n.key));
  for (const n of nrens) {
    const nren = await db.nren.upsert({
      where: { slug: n.slug },
      update: { asns: n.asns, mainDomain: n.mainDomain, region: n.region },
      create: {
        slug: n.slug,
        name: n.name,
        fullName: n.fullName,
        country: n.country,
        region: n.region,
        asns: n.asns,
        mainDomain: n.mainDomain,
        consent: "ANONYMISED", // the survey promised confidentiality; NRENs opt in to being named
        anonLabel: labels.get(n.key)!,
      },
    });
    for (const [checkKey, c] of Object.entries(n.checks as Record<string, CheckSeed>)) {
      await db.verificationCheck.upsert({
        where: { nrenId_checkKey: { nrenId: nren.id, checkKey } },
        update: {},
        create: {
          nrenId: nren.id,
          checkKey,
          result: c.result,
          signal: c.signal,
          detail: c.detail,
          evidence: c.evidence,
          checkedAt: c.checkedAt ? new Date(c.checkedAt) : new Date(),
          checkedBy: "Phase 4 technical verification",
        },
      });
    }
  }

  // ---------- Accounts ----------
  // One admin. Change the password at first sign-in; MFA is enrolled then.
  const hash = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe!2026", 12);
  await db.user.upsert({
    where: { email: process.env.SEED_ADMIN_EMAIL ?? "admin@example.org" },
    update: {},
    create: { email: process.env.SEED_ADMIN_EMAIL ?? "admin@example.org", name: "Project Admin", role: "ADMIN", status: "ACTIVE", passwordHash: hash },
  });
  // Optional test accounts for development (SEED_DEMO_USERS=1).
  if (process.env.SEED_DEMO_USERS === "1") {
    const learn = await db.nren.findUniqueOrThrow({ where: { slug: "learn" } });
    for (const [email, name, role] of [
      ["approver@learn.example", "Test Approver", "APPROVER"],
      ["editor@learn.example", "Test Editor", "EDITOR"],
    ]) {
      await db.user.upsert({ where: { email }, update: {}, create: { email, name, role, nrenId: learn.id, status: "ACTIVE", passwordHash: hash } });
    }
  }

  // ---------- Tools and resources: the project's six final outputs ----------
  const tools = [
    { slug: "self-assessment", title: "NREN Cybersecurity Self-Assessment", purpose: "Answer the 19 benchmark questions online and get your Readiness Index, domain levels and next steps instantly. Nothing is stored.", domainKey: null, format: "Web tool", version: "2026.1", licence: "CC BY 4.0", url: "/self-assessment" },
    { slug: "benchmark-2026", title: "Cybersecurity Readiness Benchmark 2026", purpose: "The 7 domains, indicators, scoring system and maturity levels.", domainKey: null, format: "PDF", version: "1.0", licence: "CC BY 4.0", url: null },
    { slug: "resilience-framework", title: "Operational Resilience Framework", purpose: "Staged recommendations by maturity level and resource availability, for NREN leadership.", domainKey: null, format: "PDF", version: "1.0", licence: "CC BY 4.0", url: null },
    { slug: "self-assessment-toolkit", title: "Self-Assessment Toolkit", purpose: "Questionnaire, scoring guide, evidence checklist and improvement roadmap to run your own assessment offline.", domainKey: null, format: "XLSX / PDF", version: "1.0", licence: "CC BY 4.0", url: null },
    { slug: "technical-verification-guideline", title: "Technical Verification Guideline", purpose: "How to check RPKI, ROV, DNSSEC, FIRST, APCERT, Trusted Introducer and eduGAIN status from public data.", domainKey: "RDS", format: "PDF", version: "1.0", licence: "CC BY 4.0", url: null },
    { slug: "learn-case-study", title: "LEARN Case Study (Sri Lanka)", purpose: "The framework applied to a real lower-resourced NREN, with its improvement roadmap.", domainKey: null, format: "PDF", version: "1.0", licence: "CC BY 4.0", url: null },
    { slug: "regional-summary-2026", title: "Anonymised Regional Summary 2026", purpose: "Regional patterns and common gaps, without naming NRENs.", domainKey: null, format: "PDF", version: "1.0", licence: "CC BY 4.0", url: null },
    { slug: "technical-report-policy-brief", title: "Technical Report and Policy Brief", purpose: "Full findings for technical staff, and a short non-technical brief for boards and ministries.", domainKey: null, format: "PDF", version: "1.0", licence: "CC BY 4.0", url: null },
  ];
  for (const t of tools) {
    await db.tool.upsert({ where: { slug: t.slug }, update: {}, create: { ...t, releasedAt: new Date("2026-11-30") } });
  }

  const news = [
    {
      slug: "survey-launched",
      title: "2026 benchmark survey opens to APAC NRENs",
      body: "The APAC NREN Cybersecurity Readiness Benchmark survey is now open to around 30 NRENs across 23 economies. The 30-minute survey covers 7 everyday parts of running an NREN and can be answered by up to three people per organisation: the Director/CEO, a Technical Lead and a NOC/CSIRT Lead.\n\nEverything shared stays confidential. Each NREN's own results, benchmarked anonymously against the region, come back to them first.",
      publishedAt: new Date("2026-07-08"),
    },
    {
      slug: "apan62-interim-findings",
      title: "Interim findings presented at APAN62 in Auckland",
      body: "Early benchmark results were presented at APAN62 in Auckland, in the session \"Emerging NRENs Session 2: Cross-border Collaboration in Enhancing eNREN Security – From SOC to CIRT\".\n\nThe region shows strong technical foundations: most responding NRENs have issued RPKI ROAs, and monitoring is the strongest domain. Institutional coordination and business continuity are the biggest gaps. Session participants also helped validate the 7 domains and their relative importance.",
      publishedAt: new Date("2026-08-14"),
    },
    {
      slug: "technical-verification-complete",
      title: "Technical verification completed for 27 NRENs",
      body: "The project team has completed passive technical checks for 27 APAC NRENs using public registries: RPKI and Route Origin Validation, DNSSEC, FIRST, APCERT, Trusted Introducer and eduGAIN. The checks independently verify self-reported survey answers. No NREN system was scanned.",
      publishedAt: new Date("2026-10-13"),
    },
  ];
  for (const p of news) {
    await db.newsPost.upsert({ where: { slug: p.slug }, update: {}, create: p });
  }

  const pages = [
    {
      key: "about",
      title: "About the project",
      body: "The Cybersecurity Readiness Benchmark and Operational Resilience Framework for NRENs in lower-resourced APAC economies is an ISIF Asia Fellowship project supported by the APNIC Foundation.\n\nMany smaller National Research and Education Networks in the Asia-Pacific do not know how strong their cybersecurity really is, and have no clear plan to improve. There has been no standard way to measure or compare readiness across the region.\n\nThis project builds that measure: a benchmark of 7 operational security domains, a 1–5 maturity model, a Readiness Index for each NREN, and a free self-assessment toolkit with a phased improvement roadmap. It combines a survey, public technical checks, document review and interviews, and was validated with NREN leaders at APAN62 in Auckland. The framework is tested in depth on LEARN, Sri Lanka's NREN.\n\nAll outputs are published under a Creative Commons licence for the whole APAC community.",
    },
    {
      key: "contact",
      title: "Contact",
      body: "Project lead: Lanka Education and Research Network (LEARN), Sri Lanka.\n\nIs your NREN not yet part of the benchmark? Request a portal account and tell us about your network. The project team will review your request and set up your NREN.",
    },
  ];
  for (const p of pages) {
    await db.page.upsert({ where: { key: p.key }, update: {}, create: p });
  }

  console.log(`Seeded ${nrens.length} NRENs. Admin: ${process.env.SEED_ADMIN_EMAIL ?? "admin@example.org"}`);
  console.log('Next: npx tsx scripts/import-survey.ts "data/private/<2026 survey responses>.xlsx"');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
