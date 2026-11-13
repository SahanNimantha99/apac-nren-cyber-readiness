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
  if (process.env.NODE_ENV === "production" && (!process.env.SEED_ADMIN_EMAIL || !process.env.SEED_ADMIN_PASSWORD || process.env.SEED_ADMIN_PASSWORD.length < 16 || process.env.SEED_DEMO_USERS === "1")) {
    throw new Error("Production seeding requires an explicit admin email, a 16+ character password and no demo users. Use deploy/bootstrap.sh only for an empty installation.");
  }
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

  // ---------- Tools page: the online tool, the self-assessment toolkit (Phase 7 plan) and the reports ----------
  const CC = "CC BY 4.0";
  const tools = [
    { slug: "self-assessment", category: "online", sortOrder: 0, title: "NREN Cybersecurity Self-Assessment", purpose: "Answer the 19 benchmark questions online and get your Readiness Index, domain levels and next steps instantly. Nothing is stored.", domainKey: null, format: "Web tool", version: "2026.1", licence: CC, url: "/self-assessment" },

    { slug: "self-assessment-toolkit", category: "toolkit", sortOrder: 0, title: "Complete Self-Assessment Toolkit", purpose: "Every toolkit file in one download, to run the whole assessment offline.", domainKey: null, format: "ZIP", version: "1.0", licence: CC, url: null },
    { slug: "question-bank", category: "toolkit", sortOrder: 1, title: "Question Bank and Scoring Rules", purpose: "The 19 scored benchmark questions with every answer option mapped to a level from 1 to 5, how each domain is scored, and the evidence that proves each level. The master copy every other tool uses.", domainKey: null, format: "CSV + PDF", version: "1.0", licence: CC, url: null },
    { slug: "self-assessment-workbook", category: "toolkit", sortOrder: 2, title: "Self-Assessment Workbook", purpose: "Answer the questions offline in Excel or LibreOffice. Formulas score each domain, and the summary shows a radar chart, your three weakest domains and what the next level looks like. About 30 minutes.", domainKey: null, format: "XLSX", version: "1.0", licence: CC, url: null },
    { slug: "maturity-evidence-checklist", category: "toolkit", sortOrder: 3, title: "Maturity Model and Evidence Checklist", purpose: "What each level looks like in each domain, in plain language, and what proves it: a document, a public record, or a log or screenshot. Includes a printable checklist for each domain.", domainKey: null, format: "PDF", version: "1.0", licence: CC, url: null },
    { slug: "improvement-roadmap", category: "toolkit", sortOrder: 4, title: "Improvement Guide and Roadmap", purpose: "Improvements that move each domain up one level, each tagged by cost (free, low cost, needs budget) and roadmap stage, from Quick Wins (0 to 3 months) to Maturing (2 years or more).", domainKey: null, format: "PDF + XLSX", version: "1.0", licence: CC, url: null },
    { slug: "public-registry-checker", category: "online", sortOrder: 1, title: "Public Registry Checker", purpose: "Check eight public security records, search team aliases, review findings and download a detailed report. Public lookups only; no system scans.", domainKey: null, format: "Web tool", version: "1.0.0", licence: "MIT", url: "/registry-checker" },
    { slug: "registry-checks-manual", category: "toolkit", sortOrder: 6, title: "Public Registry Checks: Manual Guide", purpose: "Step-by-step instructions to run the same eight public-registry checks by hand in a web browser, with no script needed.", domainKey: null, format: "PDF", version: "1.0", licence: CC, url: null },
    { slug: "starter-templates", category: "toolkit", sortOrder: 7, title: "Starter Templates", purpose: "Editable templates for an incident response plan, a business continuity plan and a security policy, plus a short guide to joining FIRST, APCERT and Trusted Introducer.", domainKey: null, format: "DOCX", version: "1.0", licence: CC, url: null },
    { slug: "regional-comparison", category: "toolkit", sortOrder: 8, title: "Regional Comparison Sheet", purpose: "Paste your domain levels to see where you sit against anonymised regional averages. Available once participating NRENs agree to share anonymised data.", domainKey: null, format: "XLSX", version: "1.0", licence: CC, url: null },

    { slug: "benchmark-2026", category: "report", sortOrder: 1, title: "Cybersecurity Readiness Benchmark 2026", purpose: "The 7 domains, indicators, scoring system and maturity levels.", domainKey: null, format: "PDF", version: "1.0", licence: CC, url: null },
    { slug: "resilience-framework", category: "report", sortOrder: 2, title: "Operational Resilience Framework", purpose: "Staged recommendations by maturity level and resource availability, for NREN leadership.", domainKey: null, format: "PDF", version: "1.0", licence: CC, url: null },
    { slug: "technical-verification-guideline", category: "report", sortOrder: 3, title: "Technical Verification Guideline", purpose: "The method behind the public checks of RPKI, ROV, DNSSEC, FIRST, APCERT, Trusted Introducer and eduGAIN status.", domainKey: "RDS", format: "PDF", version: "1.0", licence: CC, url: null },
    { slug: "learn-case-study", category: "report", sortOrder: 4, title: "LEARN Case Study (Sri Lanka)", purpose: "The framework applied to a real lower-resourced NREN, with its improvement roadmap.", domainKey: null, format: "PDF", version: "1.0", licence: CC, url: null },
    { slug: "regional-summary-2026", category: "report", sortOrder: 5, title: "Anonymised Regional Summary 2026", purpose: "Regional patterns and common gaps, without naming NRENs.", domainKey: null, format: "PDF", version: "1.0", licence: CC, url: null },
    { slug: "technical-report-policy-brief", category: "report", sortOrder: 6, title: "Technical Report and Policy Brief", purpose: "Full findings for technical staff, and a short non-technical brief for boards and ministries.", domainKey: null, format: "PDF", version: "1.0", licence: CC, url: null },
  ];
  for (const t of tools) {
    // Re-seeding only re-files tools into their section; it never overwrites an admin's edits to the text or links.
    await db.tool.upsert({ where: { slug: t.slug }, update: { category: t.category, sortOrder: t.sortOrder }, create: { ...t, releasedAt: new Date("2026-11-30") } });
  }

  const news = [
    {
      slug: "survey-launched",
      author: "Project team",
      title: "2026 benchmark survey opens to APAC NRENs",
      body: "The APAC NREN Cybersecurity Readiness Benchmark survey is now open to around 30 NRENs across 23 economies. The 30-minute survey covers 7 everyday parts of running an NREN and can be answered by up to three people per organisation: the Director/CEO, a Technical Lead and a NOC/CSIRT Lead.\n\nEverything shared stays confidential. Each NREN's own results, benchmarked anonymously against the region, come back to them first.",
      publishedAt: new Date("2026-07-08"),
    },
    {
      slug: "apan62-interim-findings",
      author: "Prof. Roshan Ragel",
      title: "Interim findings presented at APAN62 in Auckland",
      body: "Prof. Roshan Ragel presented the early benchmark results at APAN62 in Auckland, in the session \"Emerging NRENs Session 2: Cross-border Collaboration in Enhancing eNREN Security – From SOC to CIRT\".\n\nThe region shows strong technical foundations: most responding NRENs have issued RPKI ROAs, and monitoring is the strongest domain. Institutional coordination and business continuity are the biggest gaps. Session participants also helped validate the 7 domains and their relative importance.",
      publishedAt: new Date("2026-08-14"),
    },
    {
      slug: "technical-verification-complete",
      author: "Project team",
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
      body: "Is your NREN not yet part of the benchmark? Request a portal account and tell us about your network. The project team will review your request and set up your NREN.",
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
