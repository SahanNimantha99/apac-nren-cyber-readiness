import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { comparisonSlug, registryComparison } from "@/lib/registry-comparison";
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

  let postBody: string | undefined;
  let input: Record<string, unknown> | undefined;
  const creatingRun = request.method === "POST" && path.join("/") === "api/runs";
  if (request.method === "POST") {
    postBody = await request.text();
    if (Buffer.byteLength(postBody) > 32768) return Response.json({ error: "Request too large" }, { status: 413 });
    if (creatingRun) {
      try {
        const parsed: unknown = JSON.parse(postBody);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
        input = parsed as Record<string, unknown>; delete input._survey;
        postBody = JSON.stringify(input);
      } catch { return Response.json({ error: "Invalid form data" }, { status: 400 }); }
    }
  }
  try {
    const user = await getCurrentUser();
    const secret = process.env.SESSION_SECRET;
    if (user && secret && secret.length >= 32) {
      const body = Buffer.from(JSON.stringify({
        uid: user.id, role: user.role, slug: user.nren?.slug ?? null,
        exp: Math.floor(Date.now() / 1000) + 60,
      })).toString("base64url");
      if (creatingRun && input && ["ADMIN", "EDITOR", "APPROVER"].includes(user.role)) {
        const slug = comparisonSlug(input.name);
        if (slug) {
          let survey;
          try { survey = await registryComparison(db, user, slug); } catch { survey = {status:"Survey data unavailable"}; }
          const payload = Buffer.from(JSON.stringify({uid:user.id,slug,exp:Math.floor(Date.now()/1000)+60,survey})).toString("base64url");
          input._survey = `${payload}.${createHmac("sha256",process.env.NREN_SURVEY_SECRET || secret).update(`registry-comparison.${payload}`).digest("hex")}`;
          postBody = JSON.stringify(input);
        }
      }
      headers.set("x-nren-identity", `${body}.${createHmac("sha256", process.env.NREN_SURVEY_SECRET || secret).update(body).digest("hex")}`);
    }
  } catch {
    // Public checks still work during a portal/database outage. Private runs fail closed.
  }

  const url = new URL(`/registry-checker/${path.map(encodeURIComponent).join("/")}`,
    process.env.REGISTRY_CHECKER_URL || "http://127.0.0.1:8765");
  try {
    const upstream = await fetch(url, {
      method: request.method, headers,
      body: postBody,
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
