import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  classify,
  eventInfo,
  storyRelation,
  summaryWarnings,
  validSummary,
  cleanText,
  draftSummary,
  feedURL,
  parseFeed,
  publicAddress,
  selectPublicAddress,
  rank,
  similar,
} from "../src/lib/security-news/feed";

const xml = readFileSync("tests/fixtures/security-news.xml", "utf8");
test("RSS metadata, clean summaries, freshness and safe XML", async () => {
  const now = new Date("2026-11-20T12:00:00Z");
  const [item] = await parseFeed(xml, now, 7);
  assert.equal(item.originalUrl, "https://example.org/exercise");
  assert.equal(
    item.summary,
    "The university completed a simulated exercise. Staff documented the recovery steps.",
  );
  assert.deepEqual(await parseFeed(xml, new Date("2026-11-28"), 7), []);
  assert.deepEqual(await parseFeed(xml, new Date("2026-11-18"), 7), []);
  assert.equal(
    cleanText(
      '<p>Safe <b>text</b></p><script>discard</script><img src="unused"/>',
    ),
    "Safe text",
  );
  await assert.rejects(parseFeed("<!DOCTYPE rss>" + xml, now, 7));
  const [second] = await parseFeed(
    xml
      .replace("<description><![CDATA[", "<description/><description><![CDATA[")
      .replace("12:00:00 GMT", "13:00:00 CET"),
    now,
    7,
  );
  assert.equal(second.summary, item.summary);
  assert.equal(
    second.publishedAt.toISOString(),
    item.publishedAt.toISOString(),
  );
  const [tracking] = await parseFeed(
    xml.replace("/exercise</link>", "/exercise?utm_source=rss#section</link>"),
    now,
    7,
  );
  assert.equal(tracking.urlKey, item.urlKey);
});
test("restricts fetch/redirect URLs and all DNS answers to public HTTPS", () => {
  for (const url of [
    "http://example.org",
    "https://localhost",
    "https://example.org:9443",
    "https://127.0.0.1",
    "https://user@example.org",
    "https://[::1]",
    "https://metadata.google.internal",
  ])
    assert.throws(() => feedURL(url));
  for (const ip of [
    "127.0.0.1",
    "10.0.1.2",
    "169.254.169.254",
    "::1",
    "::ffff:127.0.0.1",
    "fd00::1",
    "2002::1",
    "224.0.0.1",
    "100.64.1.2",
  ])
    assert.equal(publicAddress(ip), false, ip);
  assert.equal(publicAddress("1.1.1.1"), true);
  assert.equal(publicAddress("2606:4700:4700::1111"), true);
});
test("similarity flags overlaps while ranking favors education and urgent advisories", () => {
  assert.ok(
    similar(
      "University issues ransomware recovery guidance",
      "University issues ransomware recovery guidance update",
    ),
  );
  assert.ok(!similar("Network outage", "New cryptographic research"));
  assert.ok(
    rank("Critical university incident", "", "Education", 1) >
      rank("Product update", "", "Research", 10),
  );
});

test("mixed DNS answers and unsafe redirect destinations are rejected", () => {
  assert.throws(() =>
    selectPublicAddress([{ address: "1.1.1.1" }, { address: "127.0.0.1" }]),
  );
  assert.throws(() => selectPublicAddress([]));
  assert.equal(selectPublicAddress([{ address: "1.1.1.1" }]), "1.1.1.1");
  assert.throws(() =>
    feedURL(new URL("//127.0.0.1/local", "https://example.org/feed").href),
  );
});

test("news drafts remove feed boilerplate and cut-off trailing sentences", () => {
  assert.equal(
    draftSummary(
      "Speaker: Ann Mennens 10 December 2026 | 15:00–16:00 CET | Online Register today A practical webinar is available. Participants will learn useful skills. Cyber threats affect our lives, whether […] The post Webinar first appeared on GÉANT CONNECT Online.",
    ),
    "A practical webinar is available. Participants will learn useful skills.",
  );
  assert.equal(
    draftSummary("A complete sentence. Another complete sentence. [...]"),
    "A complete sentence. Another complete sentence.",
  );
  assert.equal(draftSummary("A fragment without a conclusion […]"), "");
  assert.equal(
    draftSummary("Register today to attend the event."),
    "Register today to attend the event.",
  );
  assert.equal(
    draftSummary("A complete report. The post describes the research."),
    "A complete report. The post describes the research.",
  );
  assert.equal(
    draftSummary("First. Second. Third. Fourth. Fifth."),
    "First. Second. Third. Fourth.",
  );
});

// The user supplied these ten dashboard excerpts on 22 November 2026.
const reviewed = [
  {
    title:
      "Hybrid quantum-safe high-speed networking across 8,000 km connects US and Europe with an adaptive, cryptoagile solution.",
    publisher: "GÉANT CONNECT Security",
    sourceCategory: "Education",
    source:
      "Barcelona, 16 November 2026 – A group of International research, network and technology organizations has demonstrated hybrid quantum-safe networking between Chicago and Europe at SC26, the Supercomputing Conference 2026. The infrastructure that spans Bilbao, Amsterdam and Chicago extends across 8,000 km and protects data from quantum threats at three levels in a defense-in-depth approach, from […] The post Hybrid quantum-safe high-speed networking across 8,000 km connects US and Europe with an adaptive, cryptoagile solution. first appeared on GÉANT CONNECT Online.",
    category: "Education",
    expected:
      "Barcelona, 16 November 2026 – A group of International research, network and technology organizations has demonstrated hybrid quantum-safe networking between Chicago and Europe at SC26, the Supercomputing Conference 2026.",
  },
  {
    title: "[Webinar] Stay safe online: practical cybersecurity tips",
    publisher: "GÉANT CONNECT Security",
    sourceCategory: "Education",
    source:
      "Speaker: Ann Mennens 10 December 2026 | 15:00–16:00 CET | Online Register today As part of GÉANT’s Cybersecurity Awareness Campaign, Small habits. Big impact, we are very pleased to invite you to a practical webinar with Ann Mennens from the European Commission. Cyber threats have become a feature of our everyday digital lives, whether […] The post [Webinar] Stay safe online: practical cybersecurity tips first appeared on GÉANT CONNECT Online.",
    category: "Education",
    expected:
      "As part of GÉANT’s Cybersecurity Awareness Campaign, Small habits. Big impact, we are very pleased to invite you to a practical webinar with Ann Mennens from the European Commission.",
  },
  {
    title: "2026-022: Critical vulnerabilities in Nginx",
    publisher: "CERT-EU Security Advisories",
    sourceCategory: "Advisories",
    source:
      "On 18 November 2026, F5 published an advisory addressing five vulnerabilities in NGINX that allow an unauthenticated remote attacker to execute code with the privileges of the NGINX worker process. While researchers managed to successfully demonstrate the use of CVE-2026-123007, no exploitation in the wild has been reported yet. It is recommended to swiftly update NGINX as soon as possible, prioritising internet facing appliances.",
    category: "Advisories",
    expected:
      "On 18 November 2026, F5 published an advisory addressing five vulnerabilities in NGINX that allow an unauthenticated remote attacker to execute code with the privileges of the NGINX worker process. While researchers managed to successfully demonstrate the use of CVE-2026-123007, no exploitation in the wild has been reported yet. It is recommended to swiftly update NGINX as soon as possible, prioritising internet facing appliances.",
  },
  {
    title: "eduVPN at CERN: from pilot to production service",
    publisher: "GÉANT CONNECT Security",
    sourceCategory: "Education",
    source:
      "Case study developed by GÉANT in collaboration with Edoardo Martelli, network engineer at CERN Research and education organisations need to provide secure remote access to internal services for users working across different locations, devices and network environments. Meeting this need at scale requires a solution that combines strong authentication, ease of use and the flexibility […] The post eduVPN at CERN: from pilot to production service first appeared on GÉANT CONNECT Online.",
    category: "Education",
    expected:
      "Research and education organisations need to provide secure remote access to internal services for users working across different locations, devices and network environments.",
  },
  {
    title:
      "Hackers use autonomous AI tool Cairn to find zero-day, take over server",
    publisher: "BleepingComputer",
    sourceCategory: "Threats",
    source:
      "Threat actors used the open-source AI penetration-testing framework Cairn to find a previously unknown vulnerability in a medical imaging application. [...]",
    category: "Threats",
    expected:
      "Threat actors used the open-source AI penetration-testing framework Cairn to find a previously unknown vulnerability in a medical imaging application.",
  },
  {
    title: "CVE-2026-114938: Critical vulnerability in OpenJDK Java",
    publisher: "Cisco Talos Intelligence",
    sourceCategory: "Research",
    source:
      "Cisco Talos is tracking the disclosure of a critical vulnerability in OpenJDK Java (CVE-2026-114938), dubbed “Java4Shell,” with a CVSS 4.0 score of 9.2 that may lead to unauthenticated remote code execution (RCE).",
    category: "Advisories",
    expected:
      "Cisco Talos is tracking the disclosure of a critical vulnerability in OpenJDK Java (CVE-2026-114938), dubbed “Java4Shell,” with a CVSS 4.0 score of 9.2 that may lead to unauthenticated remote code execution (RCE).",
  },
  {
    title:
      'Java4Shell, NGINX2Shell and more: Why we are not at "Yellow", (Wed, Nov 18th)',
    publisher: "SANS Internet Storm Center",
    sourceCategory: "Threats",
    source:
      'About a month ago, we went to Infocon Yellow for the first time in a few years. We decided to address the php2shell vulnerability and alert our readers to its significant impact. Following php2shell, we had a number of vulnerabilities and events that may also have scored high enough to trigger an Infocon "Yellow" [infocon]. In the last few days, we had a major Microsoft 365 outage, a critical vulnerability in Java, and a critical vulnerability in NGINX, which was disclosed today.',
    category: "Threats",
    expected:
      'About a month ago, we went to Infocon Yellow for the first time in a few years. We decided to address the php2shell vulnerability and alert our readers to its significant impact. Following php2shell, we had a number of vulnerabilities and events that may also have scored high enough to trigger an Infocon "Yellow". In the last few days, we had a major Microsoft 365 outage, a critical vulnerability in Java, and a critical vulnerability in NGINX, which was disclosed today.',
  },
  {
    title:
      "[Security Blog] Series of Cybersecurity Incidents Affecting Hong Kong Organisations: HKCERT Urges Organisations to Strengthen Data Risk Management",
    publisher: "HKCERT Security Bulletin and Blog",
    sourceCategory: "Asia-Pacific",
    source:
      "Guard against third-party and cloud systems becoming points of entry and reduce the risk of large-scale &lt;p style=&quot;text-align: center;&quot;&gt;&lt;img alt=&quot;&quot; class=&quot;respon-img&quot; src=&quot;/preview/f/blog/915059/920252/0p0/18112026blog.png&quot; /&gt;&lt;/p&gt; &lt;p style=&quot;text-align: center;&quot;&gt;(Image generated by generative AI and reviewed under professional human supervision.)&lt;/p&gt; &lt;p&gt;&amp;nbsp;&lt;/p&gt; &lt;p&gt;A series of cybersecurity and data leakage incidents has recently affected organisations in Hong Kong across sectors including travel, education and retail. The Hong Kong Computer Emergency Response Team Coordination Centre (HKCERT) has issued a cybersecurity warning, reminding businesses and organisations that, as daily operations increasingly rely on cloud platforms and third-party service providers, they must not only guard against hackers directly compromising their core networks, but also strengthen the management of data access risks involving third-party systems, cloud platforms and various business systems.&lt;/p&gt; &lt;p style=&quot;text-align:justify; margin-bottom:11px&quot;&gt;&amp;nbsp;&lt;/p&gt; &lt;p style=&quot;text-align:justify; margin-bottom:11px&quot;&gt;&lt;strong&gt;HKCERT urges businesses and organisations to monitor the latest cybersecurity threats closely and visit the HKCERT website for the latest security information and defence guidance. In the event of a cybersecurity incident, organisations may seek support through the HKCERT 24-hour hotline, &lt;/strong&gt;which accepts security incident reports and provides incident response and recovery support.&lt;/p&gt; &lt;p style=&quot;text-align:justify; margin-bottom:11px&quot;&gt;&amp;nbsp;&lt;/p&gt; &lt;p&gt;&lt;strong&gt;Data distributed across different systems: a single breach can increase the risk of data leakage&lt;/strong&gt;&lt;br /&gt; Several recently reported cybersecurity incidents in Hong Kong involved different organisations and systems. These included unauthorised access to the back-end administration system of EGL Tours&amp;#39; third-party information technology service provider; an incident at Hong Kong Metropolitan University that may have involved approximately 5,000 individuals; and a cybersecurity incident announced by A.S.",
    category: "Asia-Pacific",
    expected:
      "A series of cybersecurity and data leakage incidents has recently affected organisations in Hong Kong across sectors including travel, education and retail. The Hong Kong Computer Emergency Response Team Coordination Centre (HKCERT) has issued a cybersecurity warning, reminding businesses and organisations that, as daily operations increasingly rely on cloud platforms and third-party service providers, they must not only guard against hackers directly compromising their core networks, but also strengthen the management of data access risks involving third-party systems, cloud platforms and various business systems.",
  },
  {
    title: "CTO of ‘RansomwareHelp’ Indicted for Wire Fraud",
    publisher: "KrebsOnSecurity",
    sourceCategory: "Threats",
    source:
      'The chief technology officer and co-founder of ransomwarehelp.com, a six year old Florida business that claimed to use "advanced cryptographic tools" to restore data locked by ransomware, has been charged with wire fraud after an FBI sting operation found the company was simply paying the attackers for a decryption key and charging victims a markup for work that was never performed.',
    category: "Threats",
    expected:
      'The chief technology officer and co-founder of ransomwarehelp.com, a six year old Florida business that claimed to use "advanced cryptographic tools" to restore data locked by ransomware, has been charged with wire fraud after an FBI sting operation found the company was simply paying the attackers for a decryption key and charging victims a markup for work that was never performed.',
  },
  {
    title: "The State of Ransomware Q3 2026",
    publisher: "Check Point Research",
    sourceCategory: "Research",
    source:
      "Ransomware reached record levels in Q3 2026, but the scale of activity is only part of what changed. The ecosystem producing those attacks is becoming increasingly fragmented: more ransomware brands are claiming victims, the top groups account for a smaller share of overall activity, and several major organizations are pushing back against high-value ransom demands. […] The post The State of Ransomware Q3 2026 appeared first on Check Point Research.",
    category: "Threats",
    expected:
      "Ransomware reached record levels in Q3 2026, but the scale of activity is only part of what changed. The ecosystem producing those attacks is becoming increasingly fragmented: more ransomware brands are claiming victims, the top groups account for a smaller share of overall activity, and several major organizations are pushing back against high-value ransom demands.",
  },
];

for (const row of reviewed) {
  test("reviewed excerpt: " + row.title, () => {
    const text = draftSummary(row.source);
    assert.equal(text, row.expected);
    assert.equal(draftSummary(text), text);
    assert.ok(validSummary(text));
    assert.equal(
      classify(row.title, text, row.sourceCategory, row.publisher).category,
      row.category,
    );
    assert.doesNotMatch(
      text,
      /\[…\]|\[\.\.\.\]|appeared first on|first appeared on|&(?:lt|quot);/i,
    );
  });
}
test("event details, original voice, timing and qualification remain attributable", () => {
  const webinar = reviewed[1];
  const event = eventInfo(webinar.title, webinar.source);
  assert.equal(event?.speaker, "Ann Mennens");
  assert.equal(event?.time, "15:00–16:00 CET");
  assert.equal(event?.date, "10 December 2026");
  assert.equal(event?.location, "Online");
  assert.equal(event?.registrationUrl, undefined);
  assert.deepEqual(summaryWarnings(reviewed[6].expected), [
    "Publisher first-person language",
    "Relative date needs context",
  ]);
  assert.ok(
    summaryWarnings(reviewed[4].expected).includes("Needs Summary Review"),
  );
  assert.match(reviewed[2].expected, /no exploitation in the wild/);
  assert.match(reviewed[5].expected, /CVSS 4.0 score of 9.2 that may lead/);
  assert.match(reviewed[8].expected, /has been charged/);
});
test("decode nested escapes and CDATA safely while keeping paragraph boundaries", async () => {
  const escaped =
    "&amp;lt;p&amp;gt;Use TLS &amp;amp;amp; DNSSEC.&amp;lt;/p&amp;gt;&amp;lt;p&amp;gt;Don&amp;amp;#39;t disable checks.&amp;lt;/p&amp;gt;";
  assert.equal(
    cleanText(escaped),
    "Use TLS & DNSSEC.\n\nDon't disable checks.",
  );
  const raw =
    escaped +
    '<figure><img src="URL"><figcaption>Office image.</figcaption></figure><script>alert(1)</script><style>p{color:red}</style>';
  const [story] = await parseFeed(
    xml.replace(/<!\[CDATA\[[\s\S]*?\]\]>/, "<![CDATA[" + raw + "]]>"),
    new Date("2026-11-20"),
    7,
  );
  assert.equal(story.summary, "Use TLS & DNSSEC. Don't disable checks.");
  assert.equal(story.originalSummary, raw);
  await assert.rejects(parseFeed("<rss><channel></rss>", new Date(), 7));
  await assert.rejects(
    parseFeed("x".repeat(2 * 1024 * 1024 + 1), new Date(), 7),
  );
});
test("summary limits reject drafts that would silently cut claims or identifiers", () => {
  const oversized =
    "The researchers reported " +
    "a narrow limitation ".repeat(34) +
    "in CVE-2026-123456.";
  assert.equal(
    draftSummary("Prior testing was conclusive. " + oversized),
    "Prior testing was conclusive.",
  );
  assert.equal(draftSummary(oversized), "");
  assert.ok(!validSummary(oversized));
  for (const bad of [
    "",
    "No closing punctuation",
    "A cutoff [...]",
    "<IMG onerror=x> This is a sentence.",
    "An unfinished sentence ...",
  ])
    assert.ok(!validSummary(bad), bad);
  assert.equal(
    draftSummary(
      "The operator said “Wait … until the test finishes”. This is the result. […]",
    ),
    "The operator said “Wait … until the test finishes”. This is the result.",
  );
  assert.ok(validSummary("The researchers reported CVE-2026-123456."));
});
test("registration anchors require safe URLs and malformed schedules remain reviewable", () => {
  const raw =
    '<p>Speaker: Jo Lee</p><p>Venue: University Hall</p><a href="javascript:alert(1)">Register now</a><a href="https://events.example.org/join">Register here</a>';
  assert.equal(
    eventInfo("Network workshop", raw)?.registrationUrl,
    "https://events.example.org/join",
  );
  assert.equal(eventInfo("Network workshop", raw)?.location, "University Hall");
  assert.equal(
    eventInfo(
      "Webinar",
      raw.replace("https://events.example.org/join", "https://127.0.0.1/"),
    )?.registrationUrl,
    undefined,
  );
  assert.equal(
    eventInfo("Training session", "Training materials are available."),
    null,
  );
  assert.equal(
    draftSummary(
      "Register now to learn safe browsing practices. The study recommends enabling MFA.",
    ),
    "Register now to learn safe browsing practices. The study recommends enabling MFA.",
  );
});
test("subject evidence overrides source defaults across all six categories", () => {
  const cases = [
    ["Security advisory: Router CVE-2025-12345", "Research", "Advisories"],
    ["Campus network upgrades secure access", "Research", "Education"],
    ["Japan publishes national data policy", "Research", "Asia-Pacific"],
    ["Hackers breach industrial firm", "Research", "Threats"],
    ["Global cybersecurity trends for boards", "Research", "Global"],
    ["Practical guidance on cryptography", "Threats", "Research"],
  ];
  for (const [title, source, expected] of cases)
    assert.equal(classify(title, "", source).category, expected);
  const tagged = classify(
    "Japan investigates university ransomware breach",
    "",
    "Global",
  );
  assert.ok(
    tagged.tags.includes("Asia-Pacific") &&
      tagged.tags.includes("Education") &&
      tagged.tags.includes("Threats"),
  );
});
test("identical source keys, overlapping headlines and technical coverage use separate outcomes", () => {
  const publishedAt = new Date("2026-11-18");
  const original = {
    title: "Router vendors disclose campus network weakness",
    publishedAt,
    sourceId: "a",
    guidKey: "publisher-key",
    urlKey: "link-key",
  };
  assert.equal(
    storyRelation(original, { ...original, title: "Updated headline" }),
    "exact",
  );
  assert.equal(
    storyRelation(original, {
      ...original,
      title: "Updated headline",
      urlKey: "new-url",
    }),
    "exact",
  );
  assert.equal(
    storyRelation(original, {
      ...original,
      sourceId: "b",
      urlKey: "other-url",
    }),
    "potential",
  );
  const sans = {
    title: reviewed[6].title,
    summary: reviewed[6].expected,
    publishedAt,
  };
  for (const i of [2, 5])
    assert.equal(
      storyRelation(sans, {
        title: reviewed[i].title,
        summary: reviewed[i].expected,
        publishedAt,
      }),
      "related",
    );
  assert.equal(
    storyRelation(sans, {
      title: reviewed[2].title,
      summary: reviewed[2].expected,
      publishedAt: new Date("2025-01-01"),
    }),
    null,
  );
  assert.equal(
    storyRelation(sans, { title: "Network training for staff", publishedAt }),
    null,
  );
});
test("source identifiers are scoped to each feed even if publishers reuse opaque IDs", async () => {
  const source = xml.replace(
    "<pubDate>",
    "<guid isPermaLink='false'>item-7</guid><pubDate>",
  );
  const date = new Date("2026-11-20");
  const [a] = await parseFeed(source, date, 7, "https://first.example/feed");
  const [b] = await parseFeed(source, date, 7, "https://second.example/feed");
  assert.ok(a.guidKey);
  assert.notEqual(a.guidKey, b.guidKey);
  assert.equal(a.urlKey, b.urlKey);
});

test("a missing or invalid publication date never becomes the collection date", async () => {
  const date = new Date("2026-11-20");
  assert.equal((await parseFeed(xml, date, 7)).length, 1);
  for (const replacement of ["", "<pubDate>unknown</pubDate>"]) {
    const undated = xml.replace(/<pubDate>.*?<\/pubDate>/, replacement);
    assert.deepEqual(await parseFeed(undated, date, 7), []);
  }
});
