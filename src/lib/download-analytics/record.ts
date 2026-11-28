import type { Tool, Prisma } from "@prisma/client";
import { db } from "../db";
import { getCurrentUser } from "../session";
import { isRegistryCheckerTool } from "../tool-kind";
import { peers, peerHeader } from "./peer";
import { visitorIP } from "./network";
import { policy } from "./policy";
import { locate } from "./geo";
import { deviceInfo } from "./request";

export async function countRequest(tool: Tool, req: Request) {
  const settings = await policy();
  if (settings.enabled) {
    try {
      const user = await getCurrentUser();
      const ip = settings.ipDays
        ? await visitorIP(
            peers.get(req.headers.get(peerHeader) ?? ""),
            settings.caddy,
          )
        : null;
      const at = new Date(),
        day = 86400000;
      const uuid = new URL(req.url).searchParams.get("request");
      const requestKey =
        uuid &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          uuid,
        )
          ? tool.id + ":" + uuid.toLowerCase()
          : null;
      const data: Prisma.ToolAccessCreateManyInput = {
        requestKey,
        at,
        expiresAt: new Date(+at + settings.detailDays * day),
        ipExpiresAt: ip ? new Date(+at + settings.ipDays * day) : null,
        toolId: tool.id,
        toolKey: tool.id,
        toolName: tool.title,
        kind: isRegistryCheckerTool(tool)
          ? "Checker launch"
          : tool.category === "online"
            ? "Tool access"
            : "Download request",
        userId: user?.id,
        accountKey: user?.id,
        name: user?.name,
        email: user?.email,
        nren: user?.nren?.name,
        role: user?.role,
        authenticated: !!user,
        ...deviceInfo(req.headers.get("user-agent")),
        ip,
        ...(ip ? locate(ip) : {}),
      };
      await db.$transaction(async (tx) => {
        const inserted = await tx.toolAccess.createMany({
          data,
          skipDuplicates: true,
        });
        if (inserted.count)
          await tx.tool.update({
            where: { id: tool.id },
            data: { downloads: { increment: 1 } },
          });
      });
      return;
    } catch {
      console.warn("Tool analytics unavailable");
    }
  }
  await db.tool
    .update({ where: { id: tool.id }, data: { downloads: { increment: 1 } } })
    .catch(() => console.warn("Tool counter unavailable"));
}
