// In-app guidance for NREN users and project admins.
// All help text lives here so it can be edited in one place. Topics are used
// by the Help & guide page (full guides) and by <HelpTip topic="…"> boxes on
// individual pages (short, task-focused steps).

export type HelpSection = {
  id: string;
  title: string;
  intro?: string;
  steps?: string[];
  tips?: string[];
  link?: { href: string; label: string };
};

export type Guide = {
  id: "nren" | "admin";
  title: string;
  audience: string;
  intro: string;
  sections: HelpSection[];
};

export const NREN_GUIDE: Guide = {
  id: "nren",
  title: "Guide for NREN users",
  audience: "NREN editors and approvers",
  intro:
    "The portal is where your NREN updates its cybersecurity readiness once a year. You answer the same questions as the 2026 benchmark survey, add evidence for improvements, and the project team reviews the update before your score changes.",
  sections: [
    {
      id: "getting-started",
      title: "1. Getting access",
      steps: [
        "Go to Request access and fill in your name, work email, job role and your NREN. If your NREN is not listed, choose “My NREN is not listed” and type its name and country.",
        "Choose Editor if you will fill in the assessment, or Approver if you are senior staff (CTO, director) who will submit on behalf of the NREN.",
        "Authorized APNIC Foundation personnel who only need named results and history can request Project Viewer access. Enter your organisation and reason; approval and two-factor authentication are still required.",
        "Wait for the approval email. The project team checks every request; until then you cannot sign in.",
        "Sign in with your email and password. The first time, the portal shows a QR code: scan it with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy or 1Password) and enter the 6-digit code.",
        "From then on, each sign-in asks for your password and the current code from the app.",
      ],
      tips: [
        "Lost or changed your phone? Ask the project team to reset your two-factor authentication; you will scan a new QR code at your next sign-in.",
        "Forgot your password? Use “Forgot password?” on the sign-in page. The link in the email is valid for 1 hour.",
        "After 5 wrong attempts the account locks for 15 minutes.",
      ],
      link: { href: "/portal/signup", label: "Request access" },
    },
    {
      id: "roles",
      title: "2. Editors and approvers",
      intro: "Each NREN has at least one approver and any number of editors. A small NREN can have one person who is the approver.",
      steps: [
        "Editors fill in and update the annual assessment, add evidence and save drafts. When finished they press “Save & send to approver”.",
        "Approvers can do everything editors do, and they submit the assessment to the project team on behalf of the NREN.",
        "Approvers also manage the team (invite or remove people) and choose how the NREN appears in published results.",
      ],
    },
    {
      id: "assessment",
      title: "3. Completing the annual assessment",
      intro: "The project team opens one round each year and emails every NREN user when it starts.",
      steps: [
        "Open Annual assessment. Last year’s answers are already selected and shown under each question.",
        "Go through the 7 domains. Change an answer only if your practice has improved or changed since last year.",
        "For every improvement, open Evidence and add at least one of: a short note, a public link (for example a Trusted Introducer or FIRST listing) or a document (PDF, image, Word, Excel, CSV or text, up to 10 MB each). For very large reports, add a link instead.",
        "Watch the Live preview on the right: it shows your estimated Readiness Index. It is an estimate until the project team reviews it.",
        "Press Save draft at any time and come back later. Nothing is sent until you submit.",
        "Editors: press “Save & send to approver” when finished; your approver gets an email.",
        "Approvers: check the answers and press “Approve & submit to project team”. The assessment is then locked while it is reviewed.",
      ],
      tips: [
        "An improvement without evidence cannot be submitted.",
        "If an answer is lower than last year (for example a certification lapsed), add a short note: it helps the reviewer.",
        "Answers that can be checked publicly (RPKI, DNSSEC, FIRST, APCERT, Trusted Introducer, eduGAIN) are verified by the project team.",
      ],
      link: { href: "/portal/assessment", label: "Open the assessment" },
    },
    {
      id: "review",
      title: "4. After you submit",
      steps: [
        "The project team compares your update with last year, looks at the evidence and may re-run public technical checks.",
        "If something needs to change, the assessment comes back as “Returned with comments”. You get an email; read the comments at the top of the assessment, update and submit again.",
        "When it is approved you get an email with your new Readiness Index, and your dashboard updates.",
        "Your new score appears on the public website when the project team publishes that year’s results (you get an email then too).",
      ],
    },
    {
      id: "results",
      title: "5. Your results, history and recommendations",
      steps: [
        "Dashboard: your current Readiness Index, the 7 domain levels, the change since last year, and the status of this year’s update.",
        "Recommendations: the next maturity step for each question, grouped into quick wins (0–3 months), building up, strengthening and maturing, with links to the free tools.",
        "History: all past years’ answers and scores. Download them as a spreadsheet (CSV) or save the page as PDF.",
        "Benchmark badge: once your results are published, your public scorecard has HTML code to show your yearly Readiness Benchmark badge on your own website.",
      ],
      link: { href: "/portal/recommendations", label: "See your recommendations" },
    },
    {
      id: "team",
      title: "6. Managing your team (approvers)",
      steps: [
        "Open Team and enter the person’s name and email, and choose Editor or Approver.",
        "They receive an email with a link (valid 7 days) to set their password, then set up two-factor authentication.",
        "To remove someone, press “Remove access” next to their name. They are signed out immediately.",
      ],
      link: { href: "/portal/team", label: "Open Team" },
    },
    {
      id: "consent",
      title: "7. How your results are published (approvers)",
      intro: "Only scores and summaries are ever public. Your answers and evidence are visible only to your NREN and the project team.",
      steps: [
        "Named: your NREN’s name and country appear on the results pages and scorecard.",
        "Anonymised (the default): your scores appear as “NREN A”, “NREN B”… with no name, country or technical-check details.",
        "Not shown: your scores are left off the public site but still count in private project analysis.",
        "Change the choice at any time under Publication consent; the public site uses it immediately.",
      ],
      link: { href: "/portal/consent", label: "Publication consent" },
    },
    {
      id: "privacy",
      title: "8. Privacy and security",
      link: { href: "/privacy", label: "Tool access privacy notice" },
      tips: [
        "Use your own account; never share passwords or authenticator codes.",
        "Upload only what is needed as evidence, and remove personal data from documents where possible.",
        "Evidence files are stored privately and can be downloaded only by your NREN and the project team.",
        "Every change to answers, reviews and scores is recorded in an audit log.",
      ],
    },
  ],
};

export const ADMIN_GUIDE: Guide = {
  id: "admin",
  title: "Guide for project admins",
  audience: "The project team",
  intro:
    "Admins approve users, run the yearly assessment round, review NREN submissions, record technical verification, publish results and keep the public website up to date. Routine work needs no developer.",
  sections: [
    {
      id: "yearly-cycle",
      title: "1. The yearly cycle at a glance",
      steps: [
        "Rounds & publishing → Create a new round for the year (e.g. 2027) with a deadline.",
        "Question bank → check that year’s questions (they are copied from the previous year when the round opens). Edit wording before opening.",
        "Rounds & publishing → Open round. Every active NREN user is emailed.",
        "During the round: Send reminders to NRENs that have not submitted; approve new sign-ups; answer questions.",
        "Review queue → review each submission, then approve or return it with comments.",
        "Technical checks → re-run the public checks for each NREN at least once per round.",
        "Close the round at the deadline, then Publish the year’s benchmark. Every NREN user is emailed and the scores go public (named or anonymised per NREN).",
      ],
      link: { href: "/portal/admin/rounds", label: "Rounds & publishing" },
    },
    {
      id: "signups",
      title: "2. Approving sign-ups",
      steps: [
        "Sign-ups & users lists pending requests at the top; you also receive an email for each one.",
        "Check that the person really works for the NREN (email domain, job role, the note). If in doubt, contact the NREN’s known contact first.",
        "Choose the NREN to link the account to. For a new participant choose “+ Create new NREN” and fill in its name and country.",
        "For a Project Viewer request, verify that the applicant is authorized APNIC Foundation personnel and check the reason. Choose Project Viewer; no NREN link or new NREN record is needed.",
        "Confirm the role (Editor, Approver or Project Viewer) and press Approve. The person is emailed and can sign in.",
        "To refuse, add a short reason and press Reject; the reason is emailed to them.",
      ],
      tips: ["Each NREN should have at least one approver.", "You can also create accounts directly at the bottom of the page; the person receives an invitation link."],
      link: { href: "/portal/admin/users", label: "Sign-ups & users" },
    },
    {
      id: "users",
      title: "3. Managing users",
      steps: [
        "Send reset link: emails a password-reset link valid for 24 hours.",
        "Reset MFA: use when someone lost their phone. They scan a new QR code at the next sign-in; their current sessions end.",
        "Disable: blocks the account and signs it out everywhere. Enable / unlock re-activates it and clears a lockout.",
        "Role: change between Editor, Approver and Admin. The person must sign in again for it to apply.",
      ],
      tips: ["You cannot disable your own account or remove your own admin role."],
    },
    {
      id: "nrens",
      title: "4. NRENs and publication",
      steps: [
        "NRENs: edit name, country, region, ASNs, main domain, CSIRT and federation (used for technical checks).",
        "Each NREN has an anonymous label (NREN A, NREN B…). Do not change labels after results are published.",
        "Publication is normally chosen by the NREN’s approver. Set it here only when the NREN has agreed in writing.",
        "Rounds & publishing → expand a round to hide or show individual scores if needed.",
      ],
      link: { href: "/portal/admin/nrens", label: "NRENs" },
    },
    {
      id: "review",
      title: "5. Reviewing submissions",
      steps: [
        "Review queue: open a submission marked “Submitted for review”.",
        "Compare the domain table (last year vs now) and the answers side by side; improvements are green, lower answers red.",
        "Open each piece of evidence. Check that it supports the new level; an improvement with no evidence is flagged.",
        "Tick Verified for answers you confirmed from public data or documents.",
        "If the evidence does not support a level, change it in the Adjust column (it is recorded in the audit log).",
        "Approve & recalculate score, or Return with comments explaining what to change. The NREN is emailed either way.",
      ],
      tips: [
        "Scores only go public once the year is published; approvals after publishing appear immediately.",
        "For the 2026 baseline, divergent answers from several respondents are noted in the submission’s review note.",
      ],
      link: { href: "/portal/admin/review", label: "Review queue" },
    },
    {
      id: "checks",
      title: "6. Technical verification",
      intro: "Only passive look-ups of public registries. Never scan or test an NREN’s systems.",
      steps: [
        "Technical checks → press Edit on an NREN.",
        "For each check (RPKI, ROV, DNSSEC, FIRST, APCERT, Trusted Introducer, eduGAIN) record the result, the maturity signal (e.g. “Level 3”), what the public data shows, and the evidence link or screenshot name.",
        "A Pass marks matching answers as verified on the scorecard. Anonymised NRENs show only the number of verified checks publicly.",
      ],
      tips: ["Write the date and keep a screenshot: routing and DNS data change over time.", "Sources: bgp.he.net / RIPEstat, APNIC Labs, DNSViz, first.org, apcert.org, trusted-introducer.org, technical.edugain.org."],
      link: { href: "/portal/admin/checks", label: "Technical checks" },
    },
    {
      id: "questions",
      title: "7. Question bank",
      steps: [
        "Each year has its own copy of the 19 questions, so past answers keep their original wording.",
        "Review the workbook questions and add any necessary help text before opening the round.",
        "Question wording and options are fixed to the workbook. Help text remains editable.",
      ],
      link: { href: "/portal/admin/questions", label: "Question bank" },
    },
    {
      id: "scoring",
      title: "8. Scoring settings",
      steps: [
        "The final workbook uses equal weights for all seven domains.",
        "Average the answered levels in each domain, multiply by 20, then average all seven domain scores.",
        "Recalculate approved scores after upgrading historical answers to the final workbook question set.",
        "The Framework page explains the fixed workbook method.",
      ],
      link: { href: "/portal/admin/settings", label: "Scoring settings" },
    },
    {
      id: "content",
      title: "9. Website content",
      steps: [
        "Content & tools → Pages: edit About and Contact text. A blank line starts a new paragraph.",
        "News: add a post with a date; untick Published to keep a draft.",
        "Tools: add each tool or report with purpose, domain, format, version, release date and licence, plus a link (e.g. GitHub) or an uploaded file. Leave the link empty to show “Coming soon”.",
      ],
      link: { href: "/portal/admin/content", label: "Content & tools" },
    },
    {
      id: "reports",
      title: "10. Reports, audit and data",
      steps: [
        "Reports: export all scores, all answers, and tool download counts as spreadsheets (for the funder report).",
        "Audit log: who changed what and when, searchable by action, target or email.",
        "The confidential survey file is imported by a developer with the import script; keep it in data/private and never upload it anywhere public.",
      ],
      tips: ["Exports contain confidential answers: store them securely and do not email them widely."],
      link: { href: "/portal/admin/reports", label: "Reports" },
    },
  ],
};

/** Short, task-focused help shown in a "How this works" box on individual pages. */
export const HELP_TIPS: Record<string, { title: string; steps: string[]; guide: { id: Guide["id"]; section: string } }> = {
  dashboard: {
    title: "Getting started",
    steps: [
      "When a round is open, press Start update to fill in this year’s assessment.",
      "Your editors fill it in; an approver submits it to the project team.",
      "Recommendations shows what to improve next; History has all past years.",
    ],
    guide: { id: "nren", section: "assessment" },
  },
  assessment: {
    title: "How to complete the assessment",
    steps: [
      "Last year’s answers are pre-selected. Change only what has improved or changed.",
      "Add evidence (note, link or file) for every improvement; it is required to submit.",
      "Save draft any time. Editors send it to the approver; the approver submits it to the project team.",
      "The live preview is an estimate until the project team approves your update.",
    ],
    guide: { id: "nren", section: "assessment" },
  },
  team: {
    title: "Managing your team",
    steps: ["Invite people by name and email; they set their own password from the email link.", "Remove access signs the person out immediately."],
    guide: { id: "nren", section: "team" },
  },
  consent: {
    title: "What the public can see",
    steps: ["Only scores and summaries are published, never answers or evidence.", "Anonymised NRENs show no name, country or technical-check details."],
    guide: { id: "nren", section: "consent" },
  },
  "admin-overview": {
    title: "Yearly checklist",
    steps: [
      "Create the round → check questions → open (NRENs are emailed).",
      "Send reminders → review submissions → re-run technical checks.",
      "Close the round → publish the benchmark (NRENs are emailed).",
    ],
    guide: { id: "admin", section: "yearly-cycle" },
  },
  "admin-users": {
    title: "Approving sign-ups",
    steps: [
      "Verify the applicant and requested role. Link Editors/Approvers to their NREN; Project Viewers need no NREN link and receive read-only project access.",
      "Approve or reject: the person is emailed either way. Each NREN needs at least one approver.",
    ],
    guide: { id: "admin", section: "signups" },
  },
  "admin-rounds": {
    title: "Running a round",
    steps: [
      "Open emails every NREN user; Send reminders emails only NRENs that have not submitted.",
      "Publish makes that year’s approved scores public and emails every NREN user.",
      "Expand a round to hide or show individual scores.",
    ],
    guide: { id: "admin", section: "yearly-cycle" },
  },
  "admin-review": {
    title: "How to review",
    steps: [
      "Compare with last year; open the evidence for every improvement.",
      "Tick Verified for confirmed answers; adjust a level if the evidence does not support it.",
      "Approve to recalculate the score, or return with comments. The NREN is emailed.",
    ],
    guide: { id: "admin", section: "review" },
  },
  "admin-checks": {
    title: "Recording technical checks",
    steps: ["Passive public look-ups only; never scan NREN systems.", "Record result, maturity signal, what you saw, the date and the evidence."],
    guide: { id: "admin", section: "checks" },
  },
  "admin-questions": {
    title: "Editing questions",
    steps: ["Edit a year’s questions before opening its round.", "Keep codes and level meanings stable so years stay comparable."],
    guide: { id: "admin", section: "questions" },
  },
  "admin-settings": {
    title: "Changing the scoring method",
    steps: ["Use the final workbook method and recalculate approved scores after upgrading the question bank.", "The Framework page explains the final workbook formula."],
    guide: { id: "admin", section: "scoring" },
  },
  "admin-content": {
    title: "Editing website content",
    steps: ["Pages: a blank line starts a new paragraph.", "Tools: add a link or file; leave it empty to show “Coming soon”."],
    guide: { id: "admin", section: "content" },
  },
};
