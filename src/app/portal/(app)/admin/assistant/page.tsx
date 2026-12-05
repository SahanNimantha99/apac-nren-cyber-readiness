import Link from "next/link";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { fields, keys, models, profiles } from "@/lib/assistant/policy";
import { audience, audienceFields, fieldNames } from "@/lib/assistant/audience";
import { holdAccess, saveAudience, saveSettings, setAccess } from "./actions";
export default async function Management({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireUser(["ADMIN"]);
  const q = await searchParams;
  const s = await db.aiSettings.findUniqueOrThrow({ where: { id: 1 } }),
    mode = q.profile === "PAID" ? "PAID" : "FREE",
    p = profiles(s.profiles)[mode];
  const page = Math.max(1, Math.min(100000, parseInt(q.page || "1") || 1)),
    search = (q.search || "").slice(0, 100);
  const now = new Date(),
    midnight = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
  const stats = (date: Date) =>
    db.aiUsage.aggregate({
      where: { createdAt: { gte: date } },
      _sum: { tokens: true, costMicros: true },
      _count: true,
    });
  const [today, week, month, day, spent, states, active, latest, users, docs] =
    await Promise.all([
      stats(midnight),
      stats(new Date(+now - 7 * 86400000)),
      stats(new Date(+now - 30 * 86400000)),
      stats(new Date(+now - 86400000)),
      db.aiUsage.aggregate({
        where: {
          mode: "PAID",
          createdAt: {
            gte: new Date(
              Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 120000,
            ),
          },
        },
        _sum: { costMicros: true },
      }),
      db.aiUsage.groupBy({
        by: ["status"],
        where: { createdAt: { gte: midnight } },
        _count: true,
      }),
      db.$queryRaw<
        { n: number }[]
      >`SELECT COUNT(DISTINCT "userId")::int n FROM "AiUsage" WHERE "createdAt">=CURRENT_TIMESTAMP-INTERVAL '30 days'`,
      db.aiUsage.findFirst({
        orderBy: { createdAt: "desc" },
        select: { status: true, createdAt: true },
      }),
      db.user.findMany({
        where: {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          aiBlocked: true,
          nren: { select: { name: true } },
        },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        skip: (page - 1) * 20,
        take: 21,
      }),
      db.aiDocument.findMany({
        include: { _count: { select: { sections: true } } },
        orderBy: { title: "asc" },
      }),
    ]);
  const activityPage = Math.max(
    1,
    Math.min(100000, parseInt(q.activity || "1") || 1),
  );
  const [indexStatus, activity] = await Promise.all([
    db.auditLog.findFirst({
      where: { action: "AI_INDEX" },
      orderBy: { createdAt: "desc" },
      select: { detail: true },
    }),
    db.aiUsage.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (activityPage - 1) * 15,
      take: 16,
      include: { user: { select: { name: true } } },
    }),
  ]);
  const days = [1, 7, 30].includes(Number(q.days)) ? Number(q.days) : 7;
  const since = new Date(+midnight - (days - 1) * 86400000);
  const denied = await db.aiLimitDay.aggregate({
    where: { day: { gte: since } },
    _sum: { denied: true },
  });
  const providerErrors = await db.aiUsage.count({
    where: { createdAt: { gte: since }, providerError: true },
  });
  const counts = await db.aiUsage.groupBy({
    by: ["anonymous", "status"],
    where: { createdAt: { gte: since } },
    _count: true,
    _sum: { input: true, output: true },
  });
  const rules = audience(s.audience);
  const totals = await db.aiUsage.groupBy({
    by: ["userId"],
    where: { userId: { in: users.map((u) => u.id) } },
    _sum: { tokens: true },
    _count: true,
    _max: { createdAt: true },
  });
  const current = profiles(s.profiles)[s.mode === "PAID" ? "PAID" : "FREE"];
  const usd = (n: bigint | null) =>
    "$" + (Number(n || BigInt(0)) / 1e6).toFixed(6);
  const link = (n: number) =>
    "?profile=" +
    mode +
    "&days=" +
    days +
    "&search=" +
    encodeURIComponent(search) +
    "&page=" +
    n;
  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm text-muted">Project administration</p>
        <h1 className="h1">AI management</h1>
      </header>
      <section className="card p-5 space-y-2">
        <h2 className="h2">Usage overview</h2>
        <p>
          Groq · {current.model} · {s.mode} ·{" "}
          {s.enabled ? "Enabled" : "Disabled"}
        </p>
        <p>
          Last request:{" "}
          {latest
            ? latest.status + " · " + latest.createdAt.toISOString()
            : "No connection observed"}
        </p>
        <p>
          Today (UTC): {today._count} requests · {today._sum.tokens || 0}{" "}
          tokens. Rolling 7 days: {week._sum.tokens || 0} tokens. Rolling 30
          days: {month._sum.tokens || 0} tokens · {active[0].n} active users.
        </p>
        <p>
          Remaining rolling 24-hour allowance:{" "}
          {Math.max(0, current.rpd - day._count)} requests ·{" "}
          {Math.max(0, current.tpd - (day._sum.tokens || 0))} tokens.
        </p>
        <p>
          Today by status:{" "}
          {states.map((x) => x.status + " " + x._count).join(" · ") ||
            "No requests"}
        </p>
        <p>
          Paid-equivalent estimate today: {usd(today._sum.costMicros)}. Paid
          reservations and estimated usage this UTC month:{" "}
          {usd(spent._sum.costMicros)} / ${(s.budgetCents / 100).toFixed(2)}.
          Actual charges appear in Groq billing.
        </p>
      </section>
      <section className="card space-y-3">
        <h2 className="h2">Public access and capacity</h2>
        <form action={saveAudience} className="space-y-3">
          <input type="hidden" name="revision" value={s.revision} />
          <label className="block">
            <input
              name="publicEnabled"
              type="checkbox"
              defaultChecked={s.publicEnabled}
            />{" "}
            Allow anonymous chat
          </label>
          <label className="block">
            <input
              name="widgetEnabled"
              type="checkbox"
              defaultChecked={s.widgetEnabled}
            />{" "}
            Show floating assistant
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            {fieldNames.map((k) => (
              <label key={k}>
                {audienceFields[k][0]}
                <input
                  className="input"
                  type="number"
                  name={k}
                  required
                  min={k === "reserved" || k === "pauseHours" ? 0 : 1}
                  max={audienceFields[k][2]}
                  defaultValue={
                    k === "pauseHours"
                      ? Math.max(
                          0,
                          Math.ceil((rules.pauseUntil - Date.now()) / 3600000),
                        )
                      : rules[k]
                  }
                />
              </label>
            ))}
          </div>
          <button className="btn-primary">Save access controls</button>
        </form>
      </section>
      <section className="card space-y-3">
        <h2 className="h2">Usage by audience</h2>
        <nav className="flex gap-3">
          {[1, 7, 30].map((n) => (
            <Link
              key={n}
              aria-current={n === days ? "page" : undefined}
              href={"?profile=" + mode + "&days=" + n}
            >
              {n} days
            </Link>
          ))}
        </nav>
        <p>
          Requests declined by application limits: {denied._sum.denied || 0} ·
          Provider or stream errors: {providerErrors}
        </p>
        <p>
          Last {days} UTC calendar days · Remaining monthly Paid allowance{" "}
          {usd(
            BigInt(s.budgetCents) * BigInt(10000) > (spent._sum.costMicros || 0)
              ? BigInt(s.budgetCents) * BigInt(10000) -
                  (spent._sum.costMicros || BigInt(0))
              : BigInt(0),
          )}
        </p>
        {counts.map((r) => (
          <p key={String(r.anonymous) + r.status}>
            {r.anonymous ? "Guests" : "Accounts"} · {r.status} · {r._count}{" "}
            requests · {r._sum.input || 0} input / {r._sum.output || 0} output
            tokens
          </p>
        ))}
      </section>
      <section className="card space-y-4 p-5">
        <h2 className="h2">Operating profile</h2>
        <nav className="flex gap-3">
          {(["FREE", "PAID"] as const).map((m) => (
            <Link
              aria-current={m === mode ? "page" : undefined}
              className={m === mode ? "btn-primary" : "btn-ghost"}
              key={m}
              href={"?profile=" + m}
            >
              {m === "FREE" ? "Free" : "Paid Developer"}
            </Link>
          ))}
        </nav>
        {q.message && <p role="status">{q.message.slice(0, 180)}</p>}
        <form
          key={mode + s.revision}
          action={saveSettings}
          className="space-y-4"
        >
          <input type="hidden" name="revision" value={s.revision} />
          <input type="hidden" name="profile" value={mode} />
          <label className="block">
            Approved model{" "}
            <select className="input" name="model" defaultValue={p.model}>
              {models.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            {keys.map((k) => (
              <label key={k} className="text-sm">
                {fields[k][0]}
                <input
                  className="input w-full"
                  type="number"
                  required
                  min="1"
                  max={fields[k][2]}
                  name={k}
                  defaultValue={p[k]}
                />
              </label>
            ))}
          </div>
          <label className="block">
            Conversation retention (days)
            <input
              className="input"
              name="retentionDays"
              type="number"
              min="1"
              max="365"
              required
              defaultValue={s.retentionDays}
            />
          </label>
          <label className="block">
            {mode} organization API key ·{" "}
            {(mode === "FREE" ? s.freeKey : s.paidKey)
              ? "configured"
              : "missing"}
            <input
              className="input w-full"
              name="key"
              type="password"
              autoComplete="new-password"
              placeholder="Leave blank to retain the stored key"
            />
          </label>
          {(mode === "FREE" ? s.paidKey : s.freeKey) && (
            <label className="block">
              <input type="checkbox" name="reuse" value="yes" /> Use the
              existing {mode === "FREE" ? "Paid" : "Free"} profile key for this
              profile
            </label>
          )}
          <p className="text-sm text-muted">
            Pause the assistant before changing your Groq organization’s billing
            tier. Free operation requires a Groq organization on the Free plan.
          </p>
          <label className="block">
            <input type="checkbox" name="verified" value="yes" /> I verified the{" "}
            {mode === "FREE" ? "Free-only, billing-disabled" : "Developer"}{" "}
            organization, owner approval, Zero Data Retention, model prices and
            account limits.
          </label>
          {mode === "PAID" && (
            <>
              <label className="block">
                Monthly spending budget (USD)
                <input
                  name="budget"
                  className="input"
                  type="number"
                  min="0.01"
                  max="999999.99"
                  step="0.01"
                  defaultValue={s.budgetCents ? s.budgetCents / 100 : ""}
                />
              </label>
              <label className="block">
                <input type="checkbox" name="approve" value="yes" /> I authorize
                Paid usage up to this recurring monthly budget.
              </label>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <button name="intent" value="save" className="btn-ghost">
              Save settings
            </button>
            <button name="intent" value="activate" className="btn-primary">
              Activate {mode === "FREE" ? "Free" : "Paid Developer"}
            </button>
            <button name="intent" value="disable" className="btn-ghost">
              Disable assistant
            </button>
          </div>
        </form>
      </section>
      <section className="card p-5 space-y-3">
        <h2 className="h2">User access and usage</h2>
        <form className="flex gap-2">
          <input
            aria-label="Name or email"
            name="search"
            className="input"
            defaultValue={search}
          />
          <button className="btn-ghost">Search</button>
        </form>
        {users.slice(0, 20).map((u) => {
          const row = totals.find((t) => t.userId === u.id);
          return (
            <div key={u.id} className="border-t border-line py-2">
              <strong>{u.name}</strong> · {u.role} · {u.nren?.name || "Project"}
              <p className="break-all text-sm">
                {u.email} · {row?._count || 0} requests ·{" "}
                {row?._sum.tokens || 0} tokens ·{" "}
                {row?._max.createdAt?.toISOString() || "No activity"}
              </p>
              <form action={setAccess}>
                <input type="hidden" name="id" value={u.id} />
                <input
                  type="hidden"
                  name="block"
                  value={u.aiBlocked ? "no" : "yes"}
                />
                <button className="text-brand underline">
                  {u.aiBlocked ? "Restore access" : "Restrict access"}
                </button>
              </form>
            </div>
          );
        })}
        <nav className="flex gap-4">
          {page > 1 && <Link href={link(page - 1)}>Previous</Link>}
          {users.length > 20 && <Link href={link(page + 1)}>Next</Link>}
        </nav>
      </section>
      <section className="card space-y-2 p-5">
        <h2 className="h2">Request history</h2>
        {activity.length === 0 && <p>No AI requests recorded.</p>}
        {activity.slice(0, 15).map((row) => (
          <div className="border-t border-line py-2 text-sm" key={row.id}>
            <form action={holdAccess}>
              <input type="hidden" name="event" value={row.id} />
              <label>
                Restrict this account or session (hours, 0 to lift){" "}
                <input
                  name="hours"
                  type="number"
                  min="0"
                  max="168"
                  defaultValue="1"
                  required
                />
              </label>{" "}
              <button className="text-brand">Apply restriction</button>
            </form>
            <strong>
              {row.anonymous
                ? "Anonymous visitor"
                : row.user?.name || "Former account"}
            </strong>{" "}
            · {row.createdAt.toISOString()} · {row.mode} · {row.model}
            <p>
              {row.status} · {row.tokens}{" "}
              {row.input === null ? "reserved" : "reported"} tokens ·{" "}
              {row.finishedAt
                ? ((+row.finishedAt - +row.createdAt) / 1000).toFixed(1) + " s"
                : "Duration unavailable"}
            </p>
          </div>
        ))}
        <nav className="flex gap-4">
          {activityPage > 1 && (
            <Link href={link(page) + "&activity=" + (activityPage - 1)}>
              Newer requests
            </Link>
          )}
          {activity.length > 15 && (
            <Link href={link(page) + "&activity=" + (activityPage + 1)}>
              Older requests
            </Link>
          )}
        </nav>
      </section>
      <section className="card p-5">
        <h2 className="h2">Knowledge base</h2>
        {indexStatus && <p>{indexStatus.detail}</p>}
        {docs.length === 0 ? (
          <p>Index the public documents before enabling the assistant.</p>
        ) : (
          docs.map((d) => (
            <div className="border-t border-line py-2" key={d.id}>
              <strong>{d.title}</strong>
              <p>
                {d._count.sections} sections · Indexed{" "}
                {d.indexedAt.toISOString()}
              </p>
              <code className="break-all text-xs">{d.hash}</code>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
