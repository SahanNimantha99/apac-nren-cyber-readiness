import { notFound } from "next/navigation";
import { Prisma, type ToolAccess } from "@prisma/client";
import { requireUser } from "@/lib/session";
import { decrypt } from "@/lib/crypto";
import { db } from "@/lib/db";
import { masked } from "@/lib/download-analytics/network";
import {
  root,
  href,
  size,
  parameters,
  filters,
  pageNumber,
  startOfDays,
  type Query,
} from "@/lib/download-analytics/query";
import { policy } from "@/lib/download-analytics/policy";
import { erase, searchIP } from "./actions";

export const metadata = {
  title: "Tool download analytics",
  referrer: "no-referrer" as const,
};
const fmt = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
const link = "font-medium text-brand underline";
function address(r: ToolAccess) {
  return r.ipExpiresAt && +r.ipExpiresAt > Date.now() ? r.ip : null;
}
function location(r: ToolAccess) {
  return [r.city, r.region, r.country].filter(Boolean).join(", ") || "Unknown";
}
function Pager({ q, page, total }: { q: Query; page: number; total: number }) {
  return (
    <nav
      aria-label="Results pages"
      className="flex flex-wrap items-center gap-4 text-sm"
    >
      <span>
        {total} results · Page {page} of {Math.max(1, Math.ceil(total / size))}
      </span>
      {page > 1 && (
        <a className={link} href={href(q, { page: String(page - 1) })}>
          Previous
        </a>
      )}
      {page * size < total && (
        <a className={link} href={href(q, { page: String(page + 1) })}>
          Next
        </a>
      )}
    </nav>
  );
}
function Events({ rows, q }: { rows: ToolAccess[]; q: Query }) {
  if (!rows.length)
    return (
      <p className="card text-muted">
        No tool activity matches this selection.
      </p>
    );
  return (
    <div className="card max-w-full overflow-x-auto p-0">
      <table className="table min-w-[52rem]">
        <thead>
          <tr>
            {[
              "When (UTC)",
              "Tool and event",
              "Visitor",
              "Approximate location",
              "Browser and device",
            ].map((t) => (
              <th key={t}>{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <a className={link} href={href(q, { event: r.id })}>
                  {fmt.format(r.at)}
                </a>
              </td>
              <td>
                {r.toolName}
                <small className="block text-muted">{r.kind}</small>
              </td>
              <td>
                {r.authenticated ? (
                  <a
                    className={link}
                    href={href({ view: "users", user: r.accountKey! })}
                  >
                    {r.name || "Registered user"}
                  </a>
                ) : (
                  "Anonymous"
                )}
                <small className="block break-all">
                  {[r.email, r.nren].filter(Boolean).join(" · ")}
                </small>
              </td>
              <td>
                {location(r)}
                <small className="block">{masked(address(r))}</small>
              </td>
              <td>
                {r.browser || "Unknown"} · {r.os || "Unknown"}
                <small className="block">{r.device}</small>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function DeleteForm({ id, scope }: { id: string; scope: "event" | "account" }) {
  return (
    <details className="card">
      <summary className="cursor-pointer font-semibold">
        Delete{" "}
        {scope === "event" ? "this event" : "this account’s analytics history"}
      </summary>
      <form action={erase} className="mt-3 space-y-3">
        <input type="hidden" name="scope" value={scope} />
        <input type="hidden" name="id" value={id} />
        <label className="block">
          <input type="checkbox" name="confirm" value="yes" required /> I
          confirm permanent deletion of these analytics records.
        </label>
        <button className="btn-secondary">Delete records</button>
      </form>
    </details>
  );
}
async function Detail({ q }: { q: Query }) {
  const r = await db.toolAccess.findFirst({
    where: { id: q.event, expiresAt: { gt: new Date() } },
  });
  if (!r) notFound();
  const details = {
    "Event ID": r.id,
    "When (UTC)": fmt.format(r.at),
    Tool: r.toolName,
    "Tool ID": r.toolKey,
    "Event type": r.kind,
    Visitor: r.authenticated ? "Authenticated" : "Anonymous",
    "Account ID": r.accountKey,
    Name: r.name,
    Email: r.email,
    NREN: r.nren,
    Role: r.role,
    "Network (masked)": masked(address(r)),
    "Country code": r.countryCode,
    "Approximate location": location(r),
    Browser: [r.browser, r.browserVersion].filter(Boolean).join(" "),
    OS: [r.os, r.osVersion].filter(Boolean).join(" "),
    Device: r.device,
  };
  return (
    <>
      <a className={link} href={href(q, { event: "" })}>
        Back to results
      </a>
      <h2 className="h2">Event details</h2>
      <dl className="card grid gap-4 sm:grid-cols-2">
        {Object.entries(details).map(([k, v]) => (
          <div key={k}>
            <dt className="label">{k}</dt>
            <dd className="break-words">{v || "Unknown"}</dd>
          </div>
        ))}
      </dl>
      {address(r) && (
        <form
          action={root + "/reveal?id=" + encodeURIComponent(r.id)}
          method="post"
        >
          <button className="btn-secondary">Reveal full IP (audited)</button>
        </form>
      )}
      <DeleteForm id={r.id} scope="event" />
    </>
  );
}
function Ranking({
  title,
  entries,
}: {
  title: string;
  entries: [string, number][];
}) {
  return (
    <section className="card">
      <h2 className="h2">{title}</h2>
      {entries.length ? (
        entries.map(([name, count]) => (
          <p className="mt-2 flex justify-between gap-2" key={name}>
            <span>{name}</span>
            <b>{count}</b>
          </p>
        ))
      ) : (
        <p>No recorded activity.</p>
      )}
    </section>
  );
}
async function Overview() {
  const now = new Date(),
    where = { expiresAt: { gt: now } };
  const period = (days: number) =>
    db.toolAccess.count({
      where: { ...where, at: { gte: startOfDays(now, days) } },
    });
  const [
    total,
    registered,
    today,
    week,
    month,
    tools,
    countries,
    recent,
    legacy,
    settings,
  ] = await Promise.all([
    db.toolAccess.count({ where }),
    db.toolAccess.count({ where: { ...where, authenticated: true } }),
    period(1),
    period(7),
    period(30),
    db.toolAccess.groupBy({
      by: ["toolKey"],
      where,
      _count: { toolKey: true },
      orderBy: { _count: { toolKey: "desc" } },
      take: 10,
    }),
    db.toolAccess.groupBy({
      by: ["country"],
      where,
      _count: { _all: true },
      orderBy: { _count: { id: "desc" } },
      take: 10,
    }),
    db.toolAccess.findMany({
      where,
      orderBy: [{ at: "desc" }, { id: "desc" }],
      take: 5,
    }),
    db.tool.aggregate({ _sum: { downloads: true } }),
    policy(),
  ]);
  const titles = tools.length
    ? await db.$queryRaw<{ toolKey: string; toolName: string }[]>`
    SELECT DISTINCT ON ("toolKey") "toolKey","toolName" FROM "ToolAccess"
    WHERE "toolKey" IN (${Prisma.join(tools.map((t) => t.toolKey))}) AND "expiresAt" > ${now}
    ORDER BY "toolKey","at" DESC,"id" DESC`
    : [];
  return (
    <>
      <p className="text-muted">
        {settings.enabled ? "Recording is enabled." : "Recording is paused."}{" "}
        These figures cover retained individual requests. The existing tool
        counter totals {legacy._sum.downloads ?? 0} across current tools,
        including activity before individual records began.
      </p>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {Object.entries({
          "Recorded events": total,
          Authenticated: registered,
          Anonymous: total - registered,
          Today: today,
          "Last 7 days": week,
          "Last 30 days": month,
        }).map(([k, v]) => (
          <div className="card" key={k}>
            <dt className="text-muted">{k}</dt>
            <dd className="text-2xl font-bold">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-4 sm:grid-cols-2">
        <Ranking
          title="Most accessed tools"
          entries={tools.map((t) => [
            titles.find((x) => x.toolKey === t.toolKey)?.toolName ?? t.toolKey,
            t._count.toolKey,
          ])}
        />
        <Ranking
          title="Top countries"
          entries={countries.map((c) => [
            c.country ?? "Unknown",
            c._count._all,
          ])}
        />
      </div>
      <h2 className="h2">Recent activity</h2>
      <Events rows={recent} q={{ view: "overview" }} />
    </>
  );
}
function Input({
  name,
  label,
  q,
  type = "text",
}: {
  name: string;
  label: string;
  q: Query;
  type?: string;
}) {
  return (
    <label className="label">
      {label}
      <input
        type={type}
        name={name}
        defaultValue={q[name]}
        maxLength={160}
        className="input mt-1"
      />
    </label>
  );
}
function Filters({ q }: { q: Query }) {
  const choices = {
    auth: ["registered", "anonymous"],
    role: ["ADMIN", "EDITOR", "APPROVER", "VIEWER"],
    device: ["desktop", "mobile", "tablet", "bot", "unknown"],
    range: ["1", "7", "30", "custom"],
    sort: ["newest", "oldest"],
  };
  const labels: Record<string, string> = {
    auth: "Visitor",
    range: "Date range (UTC)",
    role: "Account role",
    device: "Device",
    sort: "Order",
  };
  const names: Record<string, string> = {
    "1": "Today",
    "7": "Last 7 days",
    "30": "Last 30 days",
    custom: "Custom range",
  };
  return (
    <>
      <form
        action={root}
        className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        {["view", "user", "network"].map(
          (k) => q[k] && <input key={k} type="hidden" name={k} value={q[k]} />,
        )}
        {Object.entries({
          tool: "Tool name",
          q: "Name or email",
          nren: "NREN",
          country: "Country",
          place: "City or region",
          browser: "Browser",
          os: "Operating system",
        }).map(([k, v]) => (
          <Input key={k} name={k} label={v} q={q} />
        ))}
        {Object.entries(choices).map(([k, options]) => (
          <label key={k} className="label">
            {labels[k]}
            <select className="input mt-1" name={k} defaultValue={q[k] ?? ""}>
              <option value="">{k === "sort" ? "Newest first" : "All"}</option>
              {options.map((v) => (
                <option value={v} key={v}>
                  {names[v] ?? v}
                </option>
              ))}
            </select>
          </label>
        ))}
        <Input name="from" label="Custom start" type="date" q={q} />
        <Input name="to" label="Custom end" type="date" q={q} />
        <div className="flex items-center gap-3">
          <button className="btn-primary">Apply filters</button>
          <a className={link} href={href({ view: q.view, user: q.user ?? "" })}>
            Clear filters
          </a>
        </div>
      </form>
      <details className="card">
        <summary>Filter by retained IP {q.network ? "(active)" : ""}</summary>
        <form action={searchIP} className="mt-3 flex flex-wrap items-end gap-2">
          {Object.entries(q)
            .filter(([k]) => k !== "network")
            .map(([k, v]) => (
              <input key={k} type="hidden" name={k} value={v} />
            ))}
          <label className="label">
            Exact IP address
            <input className="input" name="address" maxLength={45} required />
          </label>
          <button className="btn-secondary">Search IP (audited)</button>
        </form>
      </details>
    </>
  );
}
async function Activity({ q, admin }: { q: Query; admin: string }) {
  let ip = null;
  if (q.network)
    try {
      const t = JSON.parse(decrypt(q.network));
      if (
        t.purpose === "analytics.search" &&
        t.admin === admin &&
        t.until > Date.now()
      )
        ip = t.ip;
    } catch {}
  const where = filters(q, new Date(), ip);
  const total = await db.toolAccess.count({ where }),
    page = pageNumber(q, total);
  const order = q.sort === "oldest" ? "asc" : "desc";
  const rows = await db.toolAccess.findMany({
    where,
    orderBy: [{ at: order }, { id: order }],
    take: size,
    skip: (page - 1) * size,
  });
  return (
    <>
      {q.network && !ip && (
        <p role="status">IP search expired. Enter the address again.</p>
      )}
      <Filters q={q} />
      <Events rows={rows} q={q} />
      <Pager q={q} page={page} total={total} />
    </>
  );
}
async function Users({ q, admin }: { q: Query; admin: string }) {
  if (q.user) {
    const user = await db.user.findUnique({
      where: { id: q.user },
      select: {
        name: true,
        email: true,
        role: true,
        nren: { select: { name: true } },
      },
    });
    const where = { accountKey: q.user, expiresAt: { gt: new Date() } };
    const recent = await db.toolAccess.findMany({
      where,
      orderBy: [{ at: "desc" }, { id: "desc" }],
      take: 3,
    });
    if (!user && !recent.length) notFound();
    const u = user ?? recent[0];
    return (
      <>
        <a className={link} href={href({ view: "users" })}>
          Choose another user
        </a>
        <section className="card">
          <h2 className="h2">{u.name}</h2>
          <p className="break-all">
            {u.email} · {u.role} ·{" "}
            {(user ? user.nren?.name : recent[0]?.nren) ?? "No NREN"}
          </p>
          <p>{await db.toolAccess.count({ where })} recorded events</p>
          {recent.length > 0 && (
            <p>Recent tools: {recent.map((r) => r.toolName).join(", ")}</p>
          )}
        </section>
        <Activity q={q} admin={admin} />
        <DeleteForm id={q.user} scope="account" />
      </>
    );
  }
  const s = q.q?.replace(/[\\%_]/g, "\\$&");
  const where = s
    ? {
        OR: [
          { name: { contains: s, mode: "insensitive" as const } },
          { email: { contains: s, mode: "insensitive" as const } },
        ],
      }
    : {};
  const total = await db.user.count({ where }),
    page = pageNumber(q, total);
  const users = await db.user.findMany({
    where,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: size,
    skip: (page - 1) * size,
    select: { id: true, name: true, email: true, role: true },
  });
  return (
    <>
      <form className="card flex flex-wrap items-end gap-3">
        <input type="hidden" name="view" value="users" />
        <Input name="q" label="Find a registered user" q={q} />
        <button className="btn-secondary">Search users</button>
      </form>
      <ul className="card divide-y divide-line">
        {users.map((u) => (
          <li className="py-2 break-words" key={u.id}>
            <a className={link} href={href({ view: "users", user: u.id })}>
              {u.name}
            </a>{" "}
            · {u.email} · {u.role}
          </li>
        ))}
        {!users.length && <li>No matching accounts.</li>}
      </ul>
      <Pager q={q} page={page} total={total} />
    </>
  );
}
export default async function Analytics({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireUser(["ADMIN"]),
    q = parameters(await searchParams);
  q.view = ["activity", "users"].includes(q.view) ? q.view : "overview";
  return (
    <div className="min-w-0 space-y-5">
      <h1 className="h1">Tool download analytics</h1>
      <nav aria-label="Analytics views" className="flex flex-wrap gap-2">
        {Object.entries({
          overview: "Overview",
          activity: "All download activity",
          users: "Individual user history",
        }).map(([v, label]) => (
          <a
            key={v}
            aria-current={q.view === v ? "page" : undefined}
            className={q.view === v ? "btn-primary" : "btn-secondary"}
            href={href({ view: v })}
          >
            {label}
          </a>
        ))}
      </nav>
      {q.notice && <p role="status">{q.notice}</p>}
      {q.event ? (
        <Detail q={q} />
      ) : q.view === "users" ? (
        <Users q={q} admin={admin.id} />
      ) : q.view === "activity" ? (
        <Activity q={q} admin={admin.id} />
      ) : (
        <Overview />
      )}
      <p className="text-xs text-muted">
        Locations are approximate.{" "}
        <a className={link} href="https://db-ip.com" rel="noreferrer">
          IP Geolocation by DB-IP
        </a>
      </p>
    </div>
  );
}
