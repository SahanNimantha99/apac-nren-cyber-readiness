import { readFile } from "node:fs/promises";
import { join } from "node:path";
export const directory = join(process.cwd(), "storage", "analytics");
const inactive = { enabled: false, caddy: false, ipDays: 0, detailDays: 365 };
export async function policy() {
  try {
    const p = JSON.parse(
      await readFile(join(directory, "policy.json"), "utf8"),
    );
    if (
      p.enabled !== true ||
      !Number.isInteger(p.ipDays) ||
      p.ipDays < 0 ||
      p.ipDays > 30 ||
      !Number.isInteger(p.detailDays) ||
      p.detailDays < 1 ||
      p.detailDays > 365 ||
      !["direct", "docker-caddy"].includes(p.proxy)
    )
      return inactive;
    return {
      enabled: true,
      caddy: p.proxy === "docker-caddy",
      ipDays: Math.min(p.ipDays, p.detailDays),
      detailDays: p.detailDays,
    };
  } catch {
    return inactive;
  }
}
