import { channel } from "node:diagnostics_channel";
import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { peers, peerHeader } from "./peer";
import { db } from "../db";

export async function purge(now = new Date()) {
  await db.toolAccess.updateMany({
    where: { ipExpiresAt: { lte: now } },
    data: { ip: null, ipExpiresAt: null },
  });
  await db.toolAccess.deleteMany({ where: { expiresAt: { lte: now } } });
}
const state = globalThis as typeof globalThis & {
  toolkitAnalyticsInstalled?: boolean;
};
export function install() {
  if (state.toolkitAnalyticsInstalled) return;
  state.toolkitAnalyticsInstalled = true;
  channel("http.server.request.start").subscribe((message) => {
    const { request, response } = message as {
      request: IncomingMessage;
      response: ServerResponse;
    };
    delete request.headers[peerHeader];
    if ((!request.url?.startsWith("/tools/") && request.url?.split("?")[0] !== "/api/assistant") || peers.size >= 4096) return;
    const handle = randomUUID(),
      forwarded = request.headers["x-forwarded-for"];
    peers.set(handle, {
      remote: request.socket.remoteAddress,
      forwarded: typeof forwarded === "string" ? forwarded : undefined,
    });
    request.headers[peerHeader] = handle;
    response.once("close", () => peers.delete(handle));
  });
  let running = false;
  const sweep = async () => {
    if (running) return;
    running = true;
    try {
      await purge();
    } catch {
      console.warn("Tool analytics retention sweep deferred");
    } finally {
      running = false;
    }
  };
  void sweep();
  setInterval(sweep, 60000).unref();
}
