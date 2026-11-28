// Helpers shared only by tests against the local disposable application.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";

export async function fixture() {
  const database = new URL(process.env.DATABASE_URL),
    site = new URL(process.env.SITE_URL);
  assert.equal(database.hostname, "127.0.0.1");
  assert.equal(database.pathname, "/nren_workbook_test");
  assert.equal(site.origin, "http://127.0.0.1:3000");
  const db = new PrismaClient(),
    marker = randomUUID(),
    users = [],
    tools = [];
  const nren = await db.nren.create({
    data: {
      slug: marker,
      name: "Analytics fixture",
      fullName: "Local fixture",
      country: "Test",
      anonLabel: "Fixture",
    },
  });
  async function account(role) {
    const user = await db.user.create({
      data: {
        name: role + " " + marker,
        email: role + marker + "@example.invalid",
        status: "ACTIVE",
        role,
        passwordHash: "fixture",
        nrenId: ["EDITOR", "APPROVER"].includes(role) ? nren.id : null,
      },
    });
    users.push(user.id);
    const token = await new SignJWT({
      uid: user.id,
      sv: user.sessionVersion,
      stage: "full",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("10m")
      .sign(new TextEncoder().encode(process.env.SESSION_SECRET));
    return { ...user, token };
  }
  async function tool(checker = false) {
    const t = await db.tool.create({
      data: {
        slug: randomUUID(),
        title: (checker ? "Checker " : "File ") + marker,
        purpose: "Fixture",
        format: "PDF",
        version: "1",
        licence: "test",
        releasedAt: new Date(),
        url: checker
          ? "https://example.org/registry-checker/"
          : "https://example.org/file.pdf",
        category: checker ? "online" : "toolkit",
        sortOrder: 4,
      },
    });
    tools.push(t.id);
    return t;
  }
  const request = (path, token, options = {}) =>
    fetch(new URL(path, site), {
      redirect: "manual",
      ...options,
      headers: {
        Origin: site.origin,
        ...(token ? { Cookie: "nren_session=" + token } : {}),
        ...options.headers,
      },
    });
  async function close() {
    await db.toolAccess.deleteMany({ where: { toolKey: { in: tools } } });
    await db.auditLog.deleteMany({ where: { userId: { in: users } } });
    await db.tool.deleteMany({ where: { id: { in: tools } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.nren.delete({ where: { id: nren.id } });
    await db.$disconnect();
  }
  return { db, site, marker, nren, account, tool, request, close };
}
