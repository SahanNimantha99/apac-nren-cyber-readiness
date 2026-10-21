// Facts shown in the "Why cybersecurity matters" section of the home page.
// Every figure links to the report or article it comes from. Checked 22 October 2026.
// Update the numbers here when newer editions of the reports are published.

export const FACTS_CHECKED = "October 2026";

export type Stat = { value: string; label: string; detail: string; source: string; url: string };

export const CYBER_STATS: Stat[] = [
  {
    value: "4,356",
    label: "attacks a week on each education organisation",
    detail: "Education was the most targeted sector worldwide in January to July 2025, up 41% on 2024. In Asia-Pacific the figure was 7,869 a week.",
    source: "Check Point Research, 2025",
    url: "https://blog.checkpoint.com/research/cyber-attacks-surge-against-education-sector-ahead-of-back-to-school-season/",
  },
  {
    value: "US$16.6 billion",
    label: "in cybercrime losses reported to the FBI in 2024",
    detail: "Up 33% on 2023, from 859,532 complaints. Phishing and spoofing were the most reported crimes.",
    source: "FBI Internet Crime Report 2024",
    url: "https://www.ic3.gov/AnnualReport/Reports/2024_IC3Report.pdf",
  },
  {
    value: "44%",
    label: "of data breaches involved ransomware",
    detail: "Third parties were involved in 30% of breaches, double the year before, across 12,195 confirmed breaches.",
    source: "Verizon Data Breach Investigations Report 2025",
    url: "https://www.verizon.com/about/news/2025-data-breach-investigations-report",
  },
  {
    value: "US$4.44 million",
    label: "average cost of a data breach worldwide",
    detail: "Breaches took an average of 241 days to identify and contain.",
    source: "IBM Cost of a Data Breach Report 2025",
    url: "https://www.ibm.com/reports/data-breach",
  },
];

export type Incident = {
  name: string;
  when: string;
  image: string; // file in public/images/site
  what: string;
  lesson: string;
  domain: string; // framework domain key the lesson maps to
  source: string;
  url: string;
};

export const INCIDENTS: Incident[] = [
  {
    name: "British Library",
    when: "October 2023",
    image: "banner-ransomware",
    what: "Rhysida ransomware stole about 600 GB of data, encrypted and destroyed servers, and took the national research library's systems offline for months.",
    lesson: "Have a tested recovery plan, keep backups the attacker cannot reach, and retire legacy systems.",
    domain: "IR",
    source: "British Library cyber incident review",
    url: "https://www.bl.uk/home/british-library-cyber-incident-review-8-march-2024.pdf",
  },
  {
    name: "Change Healthcare",
    when: "February 2024",
    image: "banner-shield-stream",
    what: "Attackers entered through a remote-access portal that had no multi-factor authentication, then deployed ransomware. Data on 192.7 million people was exposed.",
    lesson: "Require multi-factor authentication on every remote and privileged login.",
    domain: "TAS",
    source: "Healthcare IT News",
    url: "https://www.healthcareitnews.com/news/new-numbers-change-healthcare-data-breach-193-million-affected",
  },
  {
    name: "Snowflake customer accounts",
    when: "April to June 2024",
    image: "banner-cloud",
    what: "Passwords stolen by infostealer malware, some dating back to 2020, opened cloud accounts without multi-factor authentication. About 165 organisations were notified.",
    lesson: "Rotate old credentials, enforce MFA and limit access to trusted networks.",
    domain: "TAS",
    source: "Google Cloud / Mandiant",
    url: "https://cloud.google.com/blog/topics/threat-intelligence/unc5537-snowflake-data-theft-extortion",
  },
  {
    name: "CrowdStrike update",
    when: "July 2024",
    image: "banner-datacenter",
    what: "Not an attack: a faulty security-software update crashed about 8.5 million Windows devices, grounding flights and halting hospitals and banks.",
    lesson: "Plan for failures as well as attacks: stage updates and practise recovery.",
    domain: "BCP",
    source: "CISA alert",
    url: "https://www.cisa.gov/news-events/alerts/2024/07/19/widespread-it-outage-due-crowdstrike-update",
  },
];
