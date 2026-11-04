import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function proxy(request: NextRequest, context: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await context.params;
  const headers = new Headers();
  // Never forward a browser-supplied identity header or the portal login cookie.
  for (const name of ["content-type", "x-csrf-token"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const cookie = request.cookies.get("nren_checker_session");
  if (cookie) headers.set("cookie", `nren_checker_session=${cookie.value}`);

  try {
    const user = await getCurrentUser();
    const secret = process.env.SESSION_SECRET;
    if (user && secret && secret.length >= 32) {
      const body = Buffer.from(JSON.stringify({
        uid: user.id, role: user.role, slug: user.nren?.slug ?? null,
        exp: Math.floor(Date.now() / 1000) + 60,
      })).toString("base64url");
      headers.set("x-nren-identity", `${body}.${createHmac("sha256", secret).update(body).digest("hex")}`);
    }
  } catch {
    // Public checks still work during a portal/database outage. Private runs fail closed.
  }

  const url = new URL(`/registry-checker/${path.map(encodeURIComponent).join("/")}`,
    process.env.REGISTRY_CHECKER_URL || "http://127.0.0.1:8765");
  try {
    const upstream = await fetch(url, {
      method: request.method, headers,
      body: request.method === "POST" ? await request.text() : undefined,
      redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(30000),
    });
    const responseHeaders = new Headers(upstream.headers);
    // fetch decodes the upstream body; stale transfer headers must not be forwarded.
    for (const name of ["content-encoding", "content-length", "transfer-encoding", "connection"])
      responseHeaders.delete(name);
    responseHeaders.set("Cache-Control", "no-store");
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return Response.json({ error: "The registry checker is unavailable. Please retry shortly." },
      { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}

export const GET = proxy;
export const POST = proxy;
