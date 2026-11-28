import type { Prisma } from "@prisma/client";

export const root = "/portal/admin/download-analytics";
export const size = 25;
export type Query = Record<string, string>;
export function parameters(
  raw: Record<string, string | string[] | undefined>,
): Query {
  const out: Query = {};
  for (const key of [
    "view",
    "user",
    "event",
    "q",
    "tool",
    "nren",
    "role",
    "auth",
    "country",
    "place",
    "browser",
    "os",
    "device",
    "range",
    "from",
    "to",
    "sort",
    "page",
    "network",
    "notice",
  ]) {
    const v = raw[key];
    if (
      typeof v === "string" &&
      v.trim() &&
      v.length <= (key === "network" ? 600 : 160)
    )
      out[key] = v.trim();
  }
  return out;
}
export function href(q: Query, changes: Query = {}) {
  const merged = { ...q, ...changes };
  return (
    root +
    "?" +
    new URLSearchParams(Object.entries(merged).filter(([, v]) => v)).toString()
  );
}
export function pageNumber(q: Query, total: number) {
  const n = Number(q.page);
  return Math.min(
    Math.max(1, Math.ceil(total / size)),
    Number.isSafeInteger(n) && n > 0 ? n : 1,
  );
}
const day = 86400000;
export function startOfDays(now: Date, days: number) {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) -
      (days - 1) * day,
  );
}
function date(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(value + "T00:00:00Z");
  return Number.isFinite(+d) && d.toISOString().startsWith(value) ? d : null;
}
export function filters(
  q: Query,
  now: Date,
  ip?: string | null,
): Prisma.ToolAccessWhereInput {
  const where: Prisma.ToolAccessWhereInput = { expiresAt: { gt: now } };
  const contains = (s: string) => ({
    contains: s.replace(/[\\%_]/g, "\\$&"),
    mode: "insensitive" as const,
  });
  if (q.user) where.accountKey = q.user;
  if (q.q) where.OR = [{ name: contains(q.q) }, { email: contains(q.q) }];
  for (const key of ["nren", "country", "browser", "os"] as const)
    if (q[key]) where[key] = contains(q[key]);
  if (q.tool) where.toolName = contains(q.tool);
  if (q.place)
    where.AND = [
      { OR: [{ region: contains(q.place) }, { city: contains(q.place) }] },
    ];
  if (q.auth) where.authenticated = q.auth === "registered";
  if (q.role) where.role = q.role;
  if (q.device) where.device = q.device;
  if (q.network) {
    if (!ip) return { id: { in: [] } };
    where.ip = ip;
    where.ipExpiresAt = { gt: now };
  }
  if (["1", "7", "30"].includes(q.range))
    where.at = { gte: startOfDays(now, Number(q.range)), lte: now };
  if (q.range === "custom") {
    const from = date(q.from),
      to = date(q.to);
    if ((q.from && !from) || (q.to && !to) || (from && to && from > to))
      return { id: { in: [] } };
    where.at = {
      gte: from ?? undefined,
      lt: to ? new Date(+to + day) : undefined,
    };
  }
  return where;
}
