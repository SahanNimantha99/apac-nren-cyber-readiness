import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";

export function canonical(value?: string | null) {
  if (!value || value.includes("%") || !isIP(value)) return null;
  return ipaddr.process(value).toString();
}
export function publicAddress(value?: string | null) {
  const addr = canonical(value);
  if (!addr) return null;
  const ip = ipaddr.parse(addr);
  if (ip.range() !== "unicast") return null;
  if (
    ip instanceof ipaddr.IPv6 &&
    (!ip.match(ipaddr.parseCIDR("2000::/3")) ||
      ["2001::/23", "2002::/16", "3fff::/20"].some((r) =>
        ip.match(ipaddr.parseCIDR(r)),
      ))
  )
    return null;
  return addr;
}
export type Peer = { remote?: string; forwarded?: string };
export async function visitorIP(
  peer: Peer | undefined,
  caddy: boolean,
  resolve = () => lookup("caddy", { all: true }),
) {
  if (!peer) return null;
  if (!caddy) return publicAddress(peer.remote);
  const remote = canonical(peer.remote);
  if (!remote || !peer.forwarded || peer.forwarded.includes(",")) return null;
  try {
    if ((await resolve()).some((a) => canonical(a.address) === remote))
      return publicAddress(peer.forwarded);
  } catch {
    /* DNS unavailable */
  }
  return null;
}
export function masked(ip: string | null) {
  if (!ip) return "Unknown";
  const addr = ipaddr.parse(ip);
  return addr instanceof ipaddr.IPv6
    ? addr.parts
        .slice(0, 3)
        .map((p) => p.toString(16))
        .join(":") + "::/48"
    : ip.split(".").slice(0, 3).join(".") + ".0/24";
}
