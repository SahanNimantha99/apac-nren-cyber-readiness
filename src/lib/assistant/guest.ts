import "server-only";
import { cookies } from "next/headers";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { sessionKey } from "../session";
import { peers, peerHeader } from "../download-analytics/peer";
import { visitorIP, masked } from "../download-analytics/network";
const cookieName = "nren_ai_guest";
const digest = (purpose: string, s: string) =>
  createHmac("sha256", sessionKey())
    .update(purpose + "|" + s)
    .digest("hex");
export async function guestId(days: number, issue = false) {
  const jar = await cookies(),
    token = jar.get(cookieName)?.value || "";
  const parts = /^(\d{13})\.(\d{13})\.([a-f0-9]{48})\.([a-f0-9]{64})$/.exec(
    token,
  );
  if (
    parts &&
    +parts[1] <= Date.now() &&
    +parts[2] > Date.now() &&
    Date.now() - Number(parts[1]) < days * 86400000 &&
    timingSafeEqual(
      Buffer.from(parts[4]),
      Buffer.from(digest("sign", parts.slice(1, 4).join("."))),
    )
  )
    return digest("owner", parts[3]);
  if (!issue) return null;
  const secret = randomBytes(24).toString("hex"),
    now = Date.now(),
    body = [now, now + days * 86400000, secret].join(".");
  jar.set(cookieName, body + "." + digest("sign", body), {
    httpOnly: true,
    secure: process.env.SITE_URL?.startsWith("https://"),
    sameSite: "lax",
    path: "/",
    maxAge: days * 86400,
  });
  return digest("owner", secret);
}
export async function networkKey(req: Request) {
  const peer = peers.get(req.headers.get(peerHeader) || "");
  const verified = await visitorIP(peer, true);
  return digest("network", verified ? masked(verified) : "unknown");
}
