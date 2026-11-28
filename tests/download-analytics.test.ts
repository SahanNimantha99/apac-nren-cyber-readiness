import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { gzipSync } from "node:zlib";
import {
  visitorIP,
  publicAddress,
  masked,
} from "../src/lib/download-analytics/network";
import { qualifying, deviceInfo } from "../src/lib/download-analytics/request";
import { locate } from "../src/lib/download-analytics/geo";
import {
  filters,
  pageNumber,
  parameters,
  startOfDays,
} from "../src/lib/download-analytics/query";

test("only verified peer and single Caddy-provided address count", async () => {
  const resolve = async () => [{ address: "172.18.0.4", family: 4 }];
  const peer = { remote: "::ffff:172.18.0.4", forwarded: "8.8.8.8" };
  assert.equal(await visitorIP(peer, true, resolve), "8.8.8.8");
  assert.equal(
    await visitorIP({ ...peer, remote: "172.18.0.5" }, true, resolve),
    null,
  );
  assert.equal(
    await visitorIP({ ...peer, forwarded: "8.8.8.8, 1.1.1.1" }, true, resolve),
    null,
  );
  assert.equal(await visitorIP(peer, false), null);
  assert.equal(
    await visitorIP({ remote: "1.1.1.1", forwarded: "8.8.8.8" }, false),
    "1.1.1.1",
  );
  assert.equal(
    await visitorIP(peer, true, async () => {
      throw Error("DNS");
    }),
    null,
  );
  assert.equal(await visitorIP(undefined, true, resolve), null);
});
test("IPv4/IPv6 normalization, reserved networks and masks", () => {
  for (const ip of [
    "127.0.0.1",
    "192.168.0.5",
    "169.254.169.254",
    "192.0.2.1",
    "::1",
    "ff00::1",
    "2001:db8::1",
    "fe80::1%en0",
    "bad",
  ])
    assert.equal(publicAddress(ip), null, ip);
  assert.equal(publicAddress("::ffff:8.8.8.8"), "8.8.8.8");
  assert.equal(publicAddress("2606:4700:4700::1111"), "2606:4700:4700::1111");
  assert.equal(masked("2606:4700:4700::1111"), "2606:4700:4700::/48");
  assert.equal(masked("8.8.8.8"), "8.8.8.0/24");
});
test("GET navigation excludes HEAD, Next prefetch, previews and RSC", () => {
  const url = "https://example.org/tools/sample/download";
  assert.ok(qualifying(new Request(url)));
  assert.equal(qualifying(new Request(url, { method: "HEAD" })), false);
  for (const [k, v] of [
    ["sec-purpose", "prefetch;prerender"],
    ["next-router-prefetch", "1"],
    ["rsc", "1"],
    ["purpose", "preview"],
  ])
    assert.equal(qualifying(new Request(url, { headers: { [k]: v } })), false);
});
test("bounded UA parser handles real device categories and unknowns", () => {
  for (const ua of [null, "", "??", "x".repeat(1025), "bad\nheader"])
    assert.equal(deviceInfo(ua).device, "unknown");
  const desktop = deviceInfo(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:134.0) Gecko/20100101 Firefox/134.0",
  );
  assert.deepEqual(
    [desktop.browser, desktop.browserVersion, desktop.os, desktop.device],
    ["Firefox", "134.0", "Windows", "desktop"],
  );
  assert.equal(
    deviceInfo(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1",
    ).device,
    "mobile",
  );
  assert.equal(
    deviceInfo(
      "Mozilla/5.0 (iPad; CPU OS 14_0 like Mac OS X) AppleWebKit/605.1.15 Version/14.0 Mobile/15E148 Safari/604.1",
    ).device,
    "tablet",
  );
  assert.equal(deviceInfo("Googlebot/2.1").device, "bot");
});
test("indexed local geolocation handles boundaries, gaps, missing files and both IP families", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "tool-geo-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const input = join(dir, "example.gz"),
    index = join(dir, "city.sqlite");
  writeFileSync(
    input,
    gzipSync(
      "8.8.8.0,8.8.8.255,NA,US,California,Sample,0,0\n2606::,2606::ffff,AS,LK,Central,Kandy,0,0\n",
    ),
  );
  execFileSync(process.platform === "win32" ? "py" : "python3", [
    "scripts/prepare-tool-geolocation.py",
    input,
    index,
  ]);
  for (const ip of ["8.8.8.0", "8.8.8.255"])
    assert.equal(locate(ip, index).country, "United States");
  assert.equal(locate("2606::2", index).city, "Kandy");
  assert.deepEqual(locate("8.8.9.0", index), {});
  assert.deepEqual(locate("8.8.8.8", join(dir, "missing")), {});
});
test("validated query combines filters, UTC boundaries, pagination and expired IP searches", () => {
  const now = new Date("2026-11-28T00:00:01Z");
  assert.equal(startOfDays(now, 7).toISOString(), "2026-11-22T00:00:00.000Z");
  const w = filters(
    {
      q: "a_b",
      role: "VIEWER",
      auth: "registered",
      device: "tablet",
      range: "7",
      nren: "LEARN",
      place: "Kandy",
      network: "x",
    },
    now,
    "8.8.8.8",
  );
  assert.equal(w.role, "VIEWER");
  assert.equal(w.authenticated, true);
  assert.equal(w.ip, "8.8.8.8");
  assert.equal(w.device, "tablet");
  assert.ok(w.AND && w.OR && w.at);
  assert.deepEqual(filters({ network: "expired" }, now), { id: { in: [] } });
  assert.deepEqual(filters({ range: "custom", from: "2026-02-31" }, now), {
    id: { in: [] },
  });
  assert.deepEqual(parameters({ q: ["bad"], role: "VIEWER", other: "bad" }), {
    role: "VIEWER",
  });
  assert.equal(pageNumber({ page: "1e15" }, 26), 2);
});
