import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";
import Parser from "rss-parser";
import { decodeHTMLStrict } from "entities";
import { Parser as HtmlParser } from "htmlparser2";
import { compile } from "html-to-text";
import { createHash } from "node:crypto";

export const images = {
  Global: "/images/site/banner-cloud.webp",
  Education: "/images/site/banner-datacenter.webp",
  "Asia-Pacific": "/images/site/banner-globe.webp",
  Advisories: "/images/site/banner-padlock-net.webp",
  Threats: "/images/site/banner-ransomware.webp",
  Research: "/images/site/banner-ai.webp",
};
export type Category = keyof typeof images;
export const isCategory = (s: string): s is Category =>
  Object.hasOwn(images, s);
const parser = new Parser<
  Record<string, never>,
  { id?: string; descriptions?: string[]; "content:encoded"?: string }
>({
  customFields: {
    item: [["description", "descriptions", { keepArray: true }]],
  },
});
const maxBytes = 2 * 1024 * 1024;
const day = 86_400_000;

export function publicAddress(address: string) {
  if (!ipaddr.isValid(address)) return false;
  const ip = ipaddr.parse(address);
  if (ip.range() !== "unicast") return false;
  // Only globally routed v6. Reject transition and special-purpose prefixes too.
  if (ip instanceof ipaddr.IPv6) {
    return (
      ip.match(ipaddr.parseCIDR("2000::/3")) &&
      !["2001::/23", "2002::/16", "3fff::/20"].some((cidr) =>
        ip.match(ipaddr.parseCIDR(cidr)),
      )
    );
  }
  return true;
}

export function feedURL(raw: string) {
  const url = new URL(raw);
  const host = url.hostname.toLowerCase();
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.hash ||
    raw.length > 1500 ||
    !host.includes(".") ||
    host.endsWith(".") ||
    isIP(host) ||
    host.includes(":") ||
    /\.(?:local|internal|localhost|test|invalid|home|lan)$/.test(host)
  )
    throw new Error("A public HTTPS feed hostname on port 443 is required.");
  return url;
}

export function selectPublicAddress(addresses: { address: string }[]) {
  if (
    !addresses.length ||
    addresses.some((answer) => !publicAddress(answer.address))
  ) {
    throw new Error("Non-public feed destination");
  }
  return addresses[0].address;
}

export async function fetchFeed(raw: string) {
  const signal = AbortSignal.timeout(6500);
  const abort = new Promise<never>((_, reject) =>
    signal.addEventListener(
      "abort",
      () => reject(new Error("Feed timed out")),
      { once: true },
    ),
  );
  let url = feedURL(raw);
  for (let hop = 0; hop <= 3; hop++) {
    const addresses = await Promise.race([
      lookup(url.hostname, { all: true, verbatim: true }),
      abort,
    ]);
    const address = selectPublicAddress(addresses);
    // Connect directly to the checked address; preserve the DNS name for SNI,
    // certificate verification and the Host header. No second DNS lookup.
    const response = await new Promise<import("node:http").IncomingMessage>(
      (resolve, reject) => {
        const req = request(
          {
            hostname: address,
            port: 443,
            servername: url.hostname,
            path: url.pathname + url.search,
            headers: {
              Host: url.host,
              Accept:
                "application/rss+xml, application/atom+xml, application/xml, text/xml",
              "Accept-Encoding": "identity",
              "User-Agent": "APAC-NREN-News/1.0",
            },
            signal,
            agent: false,
          },
          resolve,
        );
        req.on("error", reject);
        req.end();
      },
    );
    if ([301, 302, 303, 307, 308].includes(response.statusCode ?? 0)) {
      response.destroy();
      if (!response.headers.location) throw new Error("Invalid feed redirect");
      url = feedURL(new URL(response.headers.location, url).href);
      continue;
    }
    if (
      response.statusCode !== 200 ||
      (response.headers["content-encoding"] || "identity") !== "identity"
    ) {
      response.destroy();
      throw new Error("Feed was unavailable or used unsupported encoding");
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of response) {
      size += chunk.length;
      if (size > maxBytes) {
        response.destroy();
        throw new Error("Feed exceeds size limit");
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString("utf8");
  }
  throw new Error("Too many feed redirects");
}

const inputLimit = 32000;
export const summaryLimit = 650;
const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });
const terminal = /[.!?。！？][”’"')\]]*$/u;
const markerTail = /(?:\[\s*(?:…|\.{3})\s*\]|(?:^|\s)(?:…|\.{3}))\s*$/u;

function decodeSource(raw: string) {
  let s = raw.slice(0, inputLimit);
  for (let pass = 0; pass < 4; pass++) {
    const decoded = decodeHTMLStrict(s);
    if (decoded === s) break;
    s = decoded;
  }
  return s;
}

const toPlainText = compile({
  wordwrap: false,
  preserveNewlines: true,
  limits: { maxDepth: 40, maxChildNodes: 600, ellipsis: "" },
  selectors: [
    { selector: "a", options: { ignoreHref: true } },
    ...[
      "img",
      "picture",
      "script",
      "style",
      "iframe",
      "object",
      "svg",
      "figure",
      "figcaption",
      "caption",
      ".wp-caption",
      ".wp-caption-text",
      "button",
      "form",
      "noscript",
    ].map((selector) => ({ selector, format: "skip" })),
    { selector: "table", format: "block" },
    ...["h1", "h2", "h3", "h4", "h5", "h6"].map((selector) => ({
      selector,
      format: "block",
    })),
  ],
});

export function cleanText(raw: string) {
  return toPlainText(decodeSource(raw))
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
    .replace(/[^\S\n]+/gu, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function sentences(s: string) {
  return Array.from(segmenter.segment(s), (part) => part.segment.trim()).filter(
    Boolean,
  );
}

const months =
  "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const datePattern = new RegExp(
  `\\b(?:\\d{1,2} ${months} \\d{4}|${months} \\d{1,2},? \\d{4}|\\d{4}-\\d{2}-\\d{2})\\b`,
  "i",
);
const eventSchedule = new RegExp(
  `^Speaker[s]?:\\s*([^|]{1,120}?)\\s+(${datePattern.source})\\s*\\|\\s*([^|]{1,60})\\s*\\|\\s*(Online|Virtual|Webinar)\\b(?:\\s+Register (?:today|now|here))?\\s*`,
  "i",
);
const standaloneCredit =
  /^(?:(?:article|case study|report) (?:written|developed|prepared) by|(?:author|byline|photo credit|image credit|speaker|presenter|registration|location|venue|time|date)\s*:)/i;
const promotion =
  /^(?:(?:subscribe|sign up) (?:to|for) (?:our |the )?(?:free |weekly |daily )?(?:newsletter|mailing list)|(?:share (?:this (?:article|post|story)|on (?:linkedin|facebook|x))|follow us on|register (?:now|today|here)\s*[.!]?\s*$)|\(?\s*(?:image|illustration|photo) (?:generated|created) (?:by|with|using)\b)/i;

export function eventInfo(
  title: string,
  rawSource: string,
  articleUrl?: string,
) {
  const text = cleanText(rawSource);
  if (
    !/\b(webinar|workshop|seminar|conference|event|speaker|presenter)\b/i.test(
      title + " " + text.slice(0, 240),
    )
  )
    return null;
  const schedule = text.replace(/\s+/g, " ").match(eventSchedule);
  const field = (label: string) =>
    text
      .match(
        new RegExp(
          `(?:^|[\\n|])\\s*(?:${label}):\\s*([^\\n|]{1,140})(?=\\s*(?:$|[\\n|]))`,
          "i",
        ),
      )?.[1]
      .trim();
  const speaker = schedule?.[1] || field("Speakers?|Presenters?");
  const date = schedule?.[2] || field("Date|When")?.match(datePattern)?.[0];
  const time = schedule?.[3].trim() || field("Time");
  const location = schedule?.[4] || field("Location|Venue");
  let registrationUrl: string | undefined;
  // Stream anchor labels. Nested inline styles or deeply nested publisher markup
  // should neither determine the destination nor exhaust the JavaScript stack.
  let href: string | undefined;
  let label = "";
  const links = new HtmlParser({
    onopentag(name, attributes) {
      if (name === "a") {
        href = attributes.href;
        label = "";
      }
    },
    ontext(text) {
      if (href && label.length < 160)
        label += text.slice(0, 160 - label.length);
    },
    onclosetag(name) {
      if (name !== "a" || !href) return;
      if (
        !registrationUrl &&
        /\b(?:register|registration|book (?:a|your) (?:place|seat))\b/i.test(
          label,
        )
      ) {
        try {
          registrationUrl = feedURL(new URL(href, articleUrl).href).href;
        } catch {
          /* Preserve the source excerpt when a link cannot be validated. */
        }
      }
      href = undefined;
    },
  });
  links.end(decodeSource(rawSource));
  return speaker || date || time || location || registrationUrl
    ? { title, speaker, date, time, location, registrationUrl }
    : null;
}

function editorialParagraphs(raw: string) {
  const text = cleanText(raw)
    .replace(
      /(?:^|\s)The post\s+[\s\S]{1,600}?\s+(?:first appeared on|appeared first on)\s+[^\n]{1,180}\.?\s*$/i,
      "",
    )
    .replace(
      /(?:^|\s)(?:This (?:article|story|post) (?:was originally published (?:by|on)|originally appeared (?:on|in))|Originally published (?:by|on))\s+[^\n]{1,230}\.?\s*$/i,
      "",
    )
    .replace(/\s*\[infocon\](?=\s|[.,;:!?]|$)/gi, "")
    .replace(eventSchedule, "")
    // A byline may have lost its HTML boundary in an older stored excerpt.
    .replace(
      /^(?:Case study developed|Article written|Report prepared) by [^.!?\n]{5,190}?(?:\s+at|\s+of)\s+[A-Z][\w&.-]*(?:\s+[A-Z][\w&.-]*){0,2}?\s+(?=[A-Z][a-z]+\s+(?:and|is|are|has|have|was|were|provides?)\b)/,
      "",
    )
    .trim();
  return text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(
      (p) =>
        p &&
        !promotion.test(p) &&
        !(standaloneCredit.test(p) && !terminal.test(p)) &&
        !/^\(?\s*(?:illustrative )?(?:image|photo|illustration) (?:generated|created) (?:by|with|using)\b/i.test(
          p,
        ),
    );
}

export function draftSummary(rawSource: string) {
  const chosen: string[] = [];
  for (const paragraph of editorialParagraphs(rawSource)) {
    const p = paragraph.replace(markerTail, "").trim();
    for (const part of sentences(p)) {
      if (!terminal.test(part) || /(?:…|\.{3})[”’"')\]]*$/.test(part)) continue;
      if (promotion.test(part)) continue;
      if ([...chosen, part].join(" ").length > summaryLimit) {
        return chosen.join(" ");
      }
      chosen.push(part);
      if (chosen.length === 4) return chosen.join(" ");
    }
  }
  return chosen.join(" ");
}

export function validSummary(input: string) {
  const value = input.trim();
  return (
    value.length <= summaryLimit &&
    /\p{L}/u.test(value) &&
    value.split(/\s+/).length >= 3 &&
    !/<\/?[a-z!]|&(?:lt|gt|amp|#\d+);|\[\s*(?:…|\.{3})\s*\]/i.test(value) &&
    !markerTail.test(value) &&
    sentences(value).length <= 4 &&
    terminal.test(value)
  );
}
export function summaryWarnings(summary: string) {
  const warnings: string[] = [];
  if (
    !validSummary(summary) ||
    sentences(summary).length < 2 ||
    summary.length < 65
  )
    warnings.push("Needs Summary Review");
  if (/\b(?:us|I)\b/.test(summary) || /\b(?:we|our|ours|my)\b/i.test(summary))
    warnings.push("Publisher first-person language");
  if (
    /\b(today|yesterday|tomorrow|recently|last (?:week|month|year|few days)|this (?:week|month|year)|(?:days?|weeks?|months?) ago)\b/i.test(
      summary,
    )
  )
    warnings.push("Relative date needs context");
  return warnings;
}

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export function classify(
  title: string,
  text: string,
  sourceCategory: string,
  publisher = "",
) {
  const evidence = title + " " + text;
  const alert = /\bCVE-\d{4}-\d{4,}\b|\bCVSS\b/i;
  const advisory =
    /\b(?:security advisory|security notices?|vulnerabilit(?:y|ies)|patch(?:es|ed)?|security updates?)\b/i;
  const attacks =
    /\b(?:hackers?|threat actors?|breach(?:es|ed)?|cyberattacks?|ransomware|malware|phishing|data theft|botnet|cybercrime)\b/i;
  const sector =
    /\b(?:NRENs?|GÉANT|eduVPN|CERN|universit(?:y|ies)|campus|(?:research (?:and|&) education|research (?:and )?networks?|higher education))\b/i;
  const region =
    /\b(?:Asia[- ]Pacific|APAC|Hong Kong|Sri Lanka|Singapore|Australia|New Zealand|Japan|ASEAN|India|Korea|Taiwan|Indonesia|Bangladesh|Pakistan|Malaysia|Vietnam|Philippines|Thailand|Nepal|China)\b/i;
  const research =
    /\b(?:best practices?|guidance|tips|guide|research|cryptograph\w+|quantum|technology|technologies|protocol|lessons)\b/i;
  const global = /\b(?:worldwide|global|international|world|cross-border)\b/i;
  const tags = new Set<Category>();
  if (alert.test(evidence) || advisory.test(title)) tags.add("Advisories");
  if (attacks.test(evidence)) tags.add("Threats");
  if (sector.test(evidence)) tags.add("Education");
  if (region.test(evidence)) tags.add("Asia-Pacific");
  if (research.test(evidence)) tags.add("Research");
  if (global.test(evidence)) tags.add("Global");
  const advisoryHeadline =
    alert.test(title) || (advisory.test(title) && !attacks.test(title));
  let category: Category;
  if (advisoryHeadline || (alert.test(evidence) && !attacks.test(title)))
    category = "Advisories";
  else if (sector.test(title)) category = "Education";
  else if (region.test(title)) category = "Asia-Pacific";
  else if (attacks.test(title)) category = "Threats";
  else if (
    sourceCategory === "Education" &&
    (sector.test(evidence) || /GÉANT|Jisc/i.test(publisher))
  )
    category = "Education";
  else if (global.test(title)) category = "Global";
  else if (research.test(title)) category = "Research";
  else category = isCategory(sourceCategory) ? sourceCategory : "Global";
  tags.add(category);
  return { category, tags: [...tags] };
}

const stopWords = new Set(
  "a an the its for and on in of to at from over new more about issues warns may update report news security vulnerability vulnerabilities critical could how".split(
    " ",
  ),
);
function words(title: string) {
  return new Set(
    normalize(title)
      .split(" ")
      .filter((w) => w && !stopWords.has(w)),
  );
}
export function similar(a: string, b: string) {
  const left = words(a),
    right = words(b);
  const common = [...left].filter((w) => right.has(w)).length;
  return common >= 3 && (2 * common) / (left.size + right.size) >= 0.68;
}
export type Story = {
  title: string;
  summary?: string;
  publishedAt: Date;
  urlKey?: string;
  titleKey?: string;
  sourceId?: string;
  guidKey?: string | null;
};
export function storyRelation(
  a: Story,
  b: Story,
): "exact" | "potential" | "related" | null {
  if (
    (a.urlKey && a.urlKey === b.urlKey) ||
    (a.guidKey &&
      a.guidKey === b.guidKey &&
      a.sourceId &&
      a.sourceId === b.sourceId) ||
    (a.sourceId &&
      a.sourceId === b.sourceId &&
      normalize(a.title) === normalize(b.title))
  )
    return "exact";
  if (Math.abs(+a.publishedAt - +b.publishedAt) > 30 * day) return null;
  if (normalize(a.title) === normalize(b.title) || similar(a.title, b.title))
    return "potential";
  const text = (story: Story) => story.title + " " + (story.summary || "");
  const technicalTerms = (value: string) => {
    const terms = new Set(
      value
        .toLowerCase()
        .match(/\bcve-\d{4}-\d{4,}\b|\b[a-z][a-z0-9-]*\d+shell\b/g) || [],
    );
    // Learn product and vulnerability names from the attribution in either story.
    // Ignore articles and generic nouns when the publisher gives no proper name.
    for (const match of value.matchAll(
      /(?:[Vv]ulnerabilit(?:y|ies) in|[Ff]law in|[Dd]ubbed|[Cc]odenamed|[Tt]racked as)\s+["“‘']?([A-Z][\w.-]{2,36})/g,
    )) {
      terms.add(match[1].toLowerCase().replace(/[.-]+$/, ""));
    }
    return terms;
  };
  const left = text(a),
    right = text(b);
  const mentions = (terms: Set<string>, value: string) => {
    const tokens = new Set(
      value.toLowerCase().match(/[\p{L}\d]+(?:[.-][\p{L}\d]+)*/gu) || [],
    );
    return [...terms].some((term) => tokens.has(term));
  };
  return mentions(technicalTerms(left), right) ||
    mentions(technicalTerms(right), left)
    ? "related"
    : null;
}

export async function parseFeed(
  xml: string,
  now: Date,
  freshness: number,
  sourceUrl?: string,
) {
  if (
    Buffer.byteLength(xml) > maxBytes ||
    /<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)
  )
    throw new Error("Unsupported XML");
  const feed = await parser.parseString(xml);
  return feed.items.slice(0, 150).flatMap((item) => {
    const title = cleanText(item.title ?? "").slice(0, 350);
    const originalSummary = (
      item.summary ||
      item.descriptions?.find(
        (value) => typeof value === "string" && value.trim(),
      ) ||
      item.content ||
      item["content:encoded"] ||
      ""
    ).slice(0, 8000);
    const publishedAt = new Date(
      (item.isoDate || item.pubDate || "")
        .replace(/ CEST$/, " +0200")
        .replace(/ CET$/, " +0100"),
    );
    const age = now.getTime() - publishedAt.getTime();
    if (
      !title ||
      !originalSummary ||
      !Number.isFinite(age) ||
      age < 0 ||
      age > freshness * day
    )
      return [];
    let link: URL;
    try {
      link = new URL(item.link || "");
      if (
        !["https:", "http:"].includes(link.protocol) ||
        link.username ||
        link.password ||
        link.href.length > 2048
      )
        return [];
    } catch {
      return [];
    }
    const originalUrl = link.href;
    link.hash = "";
    for (const key of [...link.searchParams.keys()])
      if (/^utm_|^(fbclid|gclid)$/i.test(key)) link.searchParams.delete(key);
    link.searchParams.sort();
    return [
      {
        title,
        originalTitle: title,
        originalSummary,
        summary: draftSummary(originalSummary),
        publishedAt,
        originalUrl,
        guidKey:
          item.guid || item.id
            ? hash((sourceUrl || link.origin) + "\0" + (item.guid || item.id))
            : null,
        urlKey: hash(link.href),
        titleKey: hash(normalize(title)),
      },
    ];
  });
}
export function rank(
  title: string,
  summary: string,
  category: string,
  priority: number,
) {
  const text = title + " " + summary;
  return (
    priority +
    (/\b(nren|ge[aá]nt|university|universities|education|research network)\b/i.test(
      text,
    ) || category === "Education"
      ? 30
      : 0) +
    (/asia.pacific|australia|japan|singapore|sri lanka|new zealand|asean|india|korea/i.test(
      text,
    ) || category === "Asia-Pacific"
      ? 20
      : 0) +
    (/critical|actively exploited|zero.day|ransomware/i.test(text) ? 25 : 0)
  );
}
