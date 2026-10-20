// ---------------------------------------------------------------------------
// APAC NREN Cybersecurity Readiness Benchmark: framework definition
//
// Source: Phase 1 Literature Review (7 domains, 5-level maturity tables) and
// the 2026 benchmark survey (Google Form, questions 1.1 to 7.2).
//
// Option wording is copied from the survey wherever a 2026 respondent chose
// that option. Options marked `inferred: true` were not chosen by anyone in
// 2026, so their wording is reconstructed from the Literature Review maturity
// table for that level. Check them against the Google Form and correct them in
// Admin → Question bank (or here, before the first seed).
// ---------------------------------------------------------------------------

export type Option = { level: number; label: string; inferred?: boolean };
export type QuestionSeed = {
  code: string; // survey numbering, e.g. "1.1"
  text: string;
  help?: string;
  checkKey?: string; // public technical check that can verify this answer
  options: Option[];
};
export type DomainSeed = {
  key: string;
  name: string;
  short: string;
  description: string;
  standards: string; // reference standards (Literature Review)
  levels: [string, string, string, string, string]; // indicator summary per maturity level
  tip: string; // headline improvement advice for weak domains
  questions: QuestionSeed[];
};

const o = (l1: string, l2: string, l3: string, l4: string, l5: string, inferred: number[] = []): Option[] =>
  [l1, l2, l3, l4, l5].map((label, i) => ({ level: i + 1, label, ...(inferred.includes(i + 1) ? { inferred: true } : {}) }));

export const MATURITY_LEVELS = [
  { level: 1, name: "Initial", text: "Almost nothing in place. Responses are ad hoc and unpredictable." },
  { level: 2, name: "Developing", text: "Some capability exists but is inconsistent and undocumented." },
  { level: 3, name: "Defined", text: "Processes are written down, approved, and followed consistently." },
  { level: 4, name: "Managed", text: "Processes are measured, tracked, reported, and tested regularly." },
  { level: 5, name: "Optimising", text: "Continuously improving based on data, feedback, and external audit." },
];

/** Public, passive technical checks (Phase 4 Technical Verification Guideline). */
export const PUBLIC_CHECKS: Record<string, { label: string; domain: string; source: string }> = {
  RPKI: { label: "RPKI: ROAs cover the NREN's announced prefixes", domain: "RDS", source: "bgp.he.net / RIPEstat" },
  ROV: { label: "ROV: invalid routes are filtered", domain: "RDS", source: "APNIC Labs RPKI statistics" },
  DNSSEC: { label: "DNSSEC on the NREN's own domain", domain: "RDS", source: "DNSViz" },
  FIRST: { label: "FIRST membership", domain: "COORD", source: "first.org/members/teams" },
  APCERT: { label: "APCERT membership", domain: "COORD", source: "apcert.org members" },
  TI: { label: "Trusted Introducer listing / accreditation", domain: "IR", source: "trusted-introducer.org directory" },
  EDUGAIN: { label: "eduGAIN federation and NREN identity provider", domain: "TAS", source: "technical.edugain.org" },
};

export const DOMAINS: DomainSeed[] = [
  {
    key: "GOV",
    name: "Governance & Policy",
    short: "Governance",
    description: "Who owns security decisions, whether there is a budget, and whether risk is tracked or assumed.",
    standards: "GÉANT Security Baseline, ISO/IEC 27001, NIST CSF 2.0",
    levels: [
      "Named security mandate-holder; information security policy in some form",
      "Management-approved policy; security function identified; risk assessment and budget",
      "Formally approved risk strategy with review cadence; policy covers legal and regulatory obligations",
      "Board-approved policy and risk appetite; KPIs and governance reporting; internal audit",
      "Full ISMS with management review and certified external audit; third-party risk programme",
    ],
    tip: "Get a management-approved information security policy with a named owner, and a yearly documented risk assessment with its own budget line. These cost little and lift the whole benchmark.",
    questions: [
      {
        code: "1.1",
        text: "Which best describes your information security (IS) mandate and policy?",
        options: o(
          "Nobody is specifically responsible for security at our organisation, and we don't have a written policy",
          "Someone handles it informally, but we don't have a management-approved policy",
          "We have a named person responsible, and a policy approved by management that covers our legal and regulatory obligations",
          "Our board has approved a policy with a formal risk appetite statement, and senior management is accountable for it",
          "We run a full Information Security Management System, reviewed regularly and audited externally",
        ),
      },
      {
        code: "1.2",
        text: "Which best describes your risk management and budget process?",
        options: o(
          "We haven't done a risk assessment, and there's no dedicated security budget",
          "We've done an informal or ad hoc risk review, and budget gets allocated case-by-case",
          "We have a documented risk assessment and an annual budget for security",
          "We have a formally approved risk strategy with a set review schedule and a way to coordinate across departments/sectors",
          "We monitor risk continuously, report it to the board, and formally assess third-party/supply-chain risk too",
        ),
      },
      {
        code: "1.3",
        text: "Which best describes your governance oversight and reporting?",
        help: "KPI = Key Performance Indicator",
        options: o(
          "We don't track any KPIs, and there's no governance reporting",
          "We track some metrics informally, but they don't get reported upward",
          "We have defined KPIs and report them to management on a set schedule",
          "We track KPIs, report them to the board, and use them to drive internal audits",
          "Our governance is independently audited and certified on a recurring basis",
        ),
      },
    ],
  },
  {
    key: "MON",
    name: "Monitoring & Observability",
    short: "Monitoring",
    description: "Day-to-day visibility into what is happening on the network: logging, alerting and NOC coverage.",
    standards: "GÉANT CBP monitoring guides, NetFlow/IPFIX, SIEM/SOC tooling, CIS Controls",
    levels: [
      "No structured log collection or network monitoring",
      "Basic firewall/IDS alerts only; reactive and signature-based; no flow collection",
      "NetFlow/IPFIX collection; centralised log aggregation; defined NOC model",
      "Real-time anomaly detection; segmented, documented topology; 24/7 IDS/IPS; forensic log retention",
      "ML-driven behavioural profiling; automated SIEM/SOC; continuous vulnerability scanning",
    ],
    tip: "Start collecting NetFlow/IPFIX and central logs (open-source tools such as nfdump, Elastic or Wazuh are enough), and agree who reviews alerts and how often.",
    questions: [
      {
        code: "2.1",
        text: "Which best describes your network traffic monitoring capability?",
        help: "SIEM = Security Information and Event Management; SOC = Security Operations Centre; IPFIX = IP Flow Information Export",
        options: o(
          "We don't have structured log collection or network monitoring",
          "We rely on basic firewall/IDS alerts only, no flow (NetFlow/IPFIX) collection",
          "We have a NetFlow/IPFIX flow collector running, with centralised log aggregation",
          "We have real-time anomaly detection with correlation analysis, and our network topology is documented and segmented",
          "We use machine-learning-driven behavioural profiling with automated SIEM/SOC integration",
        ),
      },
      {
        code: "2.2",
        text: "Which best describes your alerting and detection process?",
        options: o(
          "We don't have any alerting process",
          "We get reactive, signature-based alerts only, and review them irregularly",
          "We have a centralised alarm system with a defined triage process",
          "We monitor 24/7 with intrusion detection/prevention and keep logs for forensics",
          "We continuously scan for vulnerabilities, including across our supply chain and third-party systems",
        ),
      },
      {
        code: "2.3",
        text: "Which best describes your Network Operations Centre (NOC) integration?",
        options: o(
          "One person handles monitoring informally alongside other duties",
          "Network engineers monitor 24/7 rather than a formal NOC",
          "We have a defined NOC model (dedicated, shared/collaborative, or outsourced)",
          "Our NOC runs 24/7 and is integrated with incident response",
          "Our NOC is integrated with an automated SOC/SIEM and reports metrics to governance",
        ),
      },
    ],
  },
  {
    key: "IR",
    name: "Incident Response & CSIRT",
    short: "Incident Response",
    description: "How prepared the team is to detect, contain, and learn from a security incident.",
    standards: "FIRST CSIRT Services Framework, ENISA SIM3, Trusted Introducer, NIST SP 800-61",
    levels: [
      "No formal incident response; fully ad hoc",
      "Incident intake with basic triage; classification scheme; named authority notified",
      "Documented response plan with root-cause analysis and containment; Trusted Introducer Listed",
      "24/7 CSIRT watch desk; forensic capability; national CSIRT coordination; TI Accredited",
      "TI Certified (audited); crisis management support; external CSIRT peer coordination",
    ],
    tip: "Write a short incident response plan (intake, triage, containment, lessons learned), run one tabletop exercise a year, and get your CSIRT listed with Trusted Introducer.",
    questions: [
      {
        code: "3.1",
        text: "Which best describes your incident response (IR) capability?",
        help: "CSIRT = Computer Security Incident Response Team",
        options: o(
          "We don't have a formal incident response capability, it's fully ad hoc",
          "We have an informal intake and basic triage process",
          "We have a documented response plan with root-cause analysis and a containment strategy",
          "We run a 24/7 CSIRT Watch Desk with forensic/sandbox capability and coordinate with the national CSIRT",
          "Our CSIRT is externally audited (e.g. TI Certified) and provides crisis management support with peer CSIRTs",
          [5],
        ),
      },
      {
        code: "3.2",
        text: "Which best describes testing of your incident response plan?",
        options: o(
          "We've not tested our plan (if we have one)",
          "We've discussed it informally but never exercised it",
          "We've run at least one tabletop exercise, with a lessons-learned review",
          "We exercise it at least annually against documented scenarios and update it afterward",
          "We exercise it regularly, get audited, and are benchmarked against external accreditation",
        ),
      },
      {
        code: "3.3",
        text: "What is your current Trusted Introducer (TI) / external accreditation status, if any?",
        checkKey: "TI",
        options: o(
          "We're not registered with Trusted Introducer or an equivalent body",
          "We're aware of Trusted Introducer but haven't applied",
          "We hold Trusted Introducer 'Listed' status",
          "We hold Trusted Introducer 'Accredited' status",
          "We hold Trusted Introducer 'Certified' status (on-site audit passed)",
          [4],
        ),
      },
    ],
  },
  {
    key: "RDS",
    name: "Routing & DNS Security",
    short: "Routing & DNS",
    description: "Two specific technical safeguards: RPKI (routing security) and DNSSEC (DNS security).",
    standards: "RPKI/ROV (Gilad et al.), RFC 4033 DNSSEC, MANRS, Internet2 Routing Integrity",
    levels: [
      "No RPKI, IRR or DNSSEC",
      "IRR objects maintained; basic BGP prefix filters",
      "RPKI ROAs for all prefixes; DNSSEC zone signing operational",
      "ROV enforced (invalid routes rejected); DNSSEC full chain of trust with validation",
      "ASPA deployed; DNSSEC KSK rollover tested; automated route filtering",
    ],
    tip: "Create RPKI ROAs for every announced prefix (free in MyAPNIC), then enable Route Origin Validation; sign your main domain with DNSSEC and publish the DS record in the parent zone.",
    questions: [
      {
        code: "4.1",
        text: "Which best describes your RPKI (routing security) implementation?",
        help: "RPKI = Resource Public Key Infrastructure",
        checkKey: "RPKI",
        options: o(
          "We haven't implemented RPKI",
          "We're aware of RPKI but haven't implemented it yet",
          "We've issued RPKI ROAs for all our IP prefixes",
          "We actively enforce Route Origin Validation (ROV), invalid routes get rejected",
          "We also deploy ASPA and automated BGP route-filter generation",
          [5],
        ),
      },
      {
        code: "4.2",
        text: "Which best describes your DNSSEC implementation?",
        help: "DNSSEC = Domain Name System Security Extensions",
        checkKey: "DNSSEC",
        options: o(
          "We haven't implemented DNSSEC signing",
          "We're aware of DNSSEC but haven't implemented it yet",
          "We have DNSSEC zone signing operational",
          "We have a full DNSSEC chain of trust (DS in the parent zone) and our resolvers validate",
          "We also run automated key management and have tested a KSK rollover",
          [4, 5],
        ),
      },
    ],
  },
  {
    key: "TAS",
    name: "Trusted Access Services",
    short: "Trusted Access",
    description: "How people log in, whether MFA holds up, and how access is controlled and reviewed.",
    standards: "MFA, REFEDS assurance profiles, eduGAIN Constitution, Sirtfi",
    levels: [
      "No MFA; shared or default credentials; no federation",
      "MFA for administrative accounts; basic access control",
      "SAML IdP in national federation and eduGAIN; documented attribute release policy",
      "REFEDS CoCo and Sirtfi; RAF Espresso; segregation of duties",
      "Phishing-resistant MFA; zero-trust access; regular access reviews; R&S entity category",
    ],
    tip: "Turn on MFA for every administrator account first, then all staff; connect your identity provider to eduGAIN through your national federation and register for Sirtfi.",
    questions: [
      {
        code: "5.1",
        text: "Which best describes multi-factor authentication (MFA) at your NREN?",
        help: "REFEDS = Research and Education FEDerations",
        options: o(
          "We don't use MFA; shared or default credentials are in use",
          "We use MFA for administrative accounts only",
          "We use MFA with documented least-privilege access for privileged accounts",
          "MFA is mandatory for all privileged accounts, aligned with REFEDS assurance profiles",
          "We require phishing-resistant MFA for all privileged accounts, with a zero-trust access architecture",
        ),
      },
      {
        code: "5.2",
        text: "Which best describes your identity federation participation?",
        checkKey: "EDUGAIN",
        options: o(
          "We have not participate in any identity federation",
          "We're aware of eduGAIN/our national federation but haven't connected yet",
          "We run a SAML 2.0 Identity Provider connected to our national federation and eduGAIN",
          "Our Identity Provider also meets REFEDS Code of Conduct and Sirtfi, and passes the eduGAIN connectivity check",
          "We also support the REFEDS Research & Scholarship category and higher identity assurance (RAF Espresso)",
          [4, 5],
        ),
      },
      {
        code: "5.3",
        text: "Which best describes your attribute release / access policy?",
        options: o(
          "We don't have a documented attribute release or access policy",
          "We have an informal understanding, but nothing documented",
          "We have a documented attribute release policy enforcing minimum-necessary disclosure",
          "We have formal procedures for granting, reviewing, and revoking privileged access, including segregation of duties",
          "We run regular access-rights review cycles, including identity assurance for third-party providers",
          [5],
        ),
      },
    ],
  },
  {
    key: "BCP",
    name: "Continuity Planning",
    short: "Continuity",
    description: "Whether critical services keep running, or recover quickly, when something goes wrong.",
    standards: "GÉANT S7 BCM Framework, ISO 22301, GÉANT CLAW",
    levels: [
      "No BCP or BIA; ad hoc responses to disruption",
      "Basic backups and recovery awareness; contact list maintained",
      "BIA with named RTO/RPO; management-approved BCP; named crisis team",
      "BCP exercised annually; dependency mapping; vendor continuity; succession of authority",
      "Full S7 / ISO 22301 implementation; board-level review; crisis simulation participation",
    ],
    tip: "List your critical services with a recovery time target for each, write a one-page continuity plan with a named crisis team, and test restoring from backup at least once a year.",
    questions: [
      {
        code: "6.1",
        text: "Which best describes your Business Impact Analysis (BIA) and recovery targets?",
        options: o(
          "We haven't done a BIA, and we don't have recovery targets",
          "We have basic backups, but no formal RTO/RPO values defined",
          "We've completed a BIA with named RTO/RPO values for each critical service",
          "We've completed dependency mapping across our people, technology, processes, facilities, and suppliers",
          "Our BIA and recovery targets are reviewed at board level and aligned with ISO 22301",
          [5],
        ),
      },
      {
        code: "6.2",
        text: "Which best describes your Business Continuity Plan (BCP)?",
        options: o(
          "We don't have a BCP",
          "We have an informal or partial BCP that management hasn't approved",
          "We have a documented BCP approved by management, with a named crisis management team",
          "Our BCP includes vendor continuity assurance and succession-of-authority provisions",
          "We run a full business continuity management cycle (S7 / ISO 22301) with management review and a 24/7 on-call disaster manager",
          [5],
        ),
      },
      {
        code: "6.3",
        text: "Which best describes testing of your continuity plan?",
        options: o(
          "We've not tested our plan (if we have one)",
          "We've discussed it informally but never exercised it",
          "We've tested it at least once, with a documented lessons-learned update",
          "We exercise it annually (tabletop or live) against documented scenarios",
          "We also take part in multi-organisation crisis simulations (e.g. GÉANT CLAW)",
          [5],
        ),
      },
    ],
  },
  {
    key: "COORD",
    name: "Institutional Coordination",
    short: "Coordination",
    description: "How connected the NREN is to the wider regional cybersecurity community.",
    standards: "APCERT, FIRST, Trusted Introducer, MISP / ISAC models, ENISA SIM3 P-17",
    levels: [
      "No participation in any coordination network; informal sharing only",
      "Informal, bilateral relationship with the national CSIRT; TLP-based sharing",
      "Formal national CSIRT liaison; FIRST or APCERT member; annual cyber drill",
      "MoU with national CSIRT; structured threat sharing (MISP); working-group participation",
      "Leadership roles (APCERT/FIRST SIGs); coordinated vulnerability disclosure; R&E ISAC membership",
    ],
    tip: "Formalise contact with your national CSIRT, join the APCERT Cyber Drill or a regional exercise, and work towards FIRST membership. Regional peers such as APAN can sponsor you.",
    questions: [
      {
        code: "7.1",
        text: "Which best describes your participation in regional/international coordination networks?",
        checkKey: "FIRST",
        options: o(
          "We've not participated in any coordination network; information sharing is informal only",
          "We have an informal, bilateral relationship with our national CSIRT",
          "We're an APCERT Operational Member or FIRST Full Member, and listed with Trusted Introducer",
          "We actively participate in APCERT Working Groups, have a formal MoU with our national CSIRT, and share threat intelligence through something like MISP",
          "We hold leadership roles in regional/international security communities (e.g. APCERT or FIRST SIGs)",
          [5],
        ),
      },
      {
        code: "7.2",
        text: "Which best describes your participation in regional cyber drills or exercises?",
        options: o(
          "We've not taken part in a regional cyber drill",
          "We're aware of the APCERT Cyber Drill/ACID but haven't taken part",
          "We take part in regional drills every year",
          "We take part every year and contribute scenarios or help organise drills",
          "We lead or host regional cyber drills",
          [4, 5],
        ),
      },
    ],
  },
];

export const QUESTION_CODES = DOMAINS.flatMap((d) => d.questions.map((q) => q.code));

/** Domain key for a survey code, e.g. "4.2" → "RDS". */
export function domainOf(code: string): string | undefined {
  return DOMAINS[parseInt(code, 10) - 1]?.key;
}

/** Equal weights until the APAN62 Budget Allocation Process weights are entered by the admin. */
export const DEFAULT_WEIGHTS: Record<string, number> = Object.fromEntries(DOMAINS.map((d) => [d.key, 1]));

/** Phased Resilience Roadmap (Phase 5). */
export const ROADMAP = [
  { stage: "Quick wins", when: "0–3 months", focus: "Fix critical gaps that cost nothing: write policies, assign responsibilities." },
  { stage: "Building up", when: "3–12 months", focus: "Develop proper processes and basic monitoring tools." },
  { stage: "Strengthening", when: "1–2 years", focus: "Invest in monitoring systems and incident response capability." },
  { stage: "Maturing", when: "2+ years", focus: "Optimise, measure continuously, lead regional coordination." },
];

/** Roadmap stage for moving a question from its current level to the next one. */
export function roadmapStage(currentLevel: number) {
  if (currentLevel <= 1) return ROADMAP[0];
  if (currentLevel === 2) return ROADMAP[1];
  if (currentLevel === 3) return ROADMAP[2];
  return ROADMAP[3];
}
