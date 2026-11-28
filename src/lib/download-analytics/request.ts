import { userAgent } from "next/server";
export function qualifying(req: Request) {
  return (
    req.method === "GET" &&
    !["purpose", "sec-purpose", "x-purpose", "x-moz"].some((k) =>
      /prefetch|preview|prerender/i.test(req.headers.get(k) ?? ""),
    ) &&
    !["next-router-prefetch", "next-router-segment-prefetch", "rsc"].some((k) =>
      req.headers.has(k),
    )
  );
}
export function deviceInfo(raw: string | null) {
  if (!raw || raw.length > 1024 || /[\x00-\x1f\x7f]/.test(raw))
    return { device: "unknown" };
  const ua = userAgent({ headers: new Headers({ "user-agent": raw }) });
  const device = ua.isBot
    ? "bot"
    : ua.device.type === "tablet"
      ? "tablet"
      : ua.device.type === "mobile"
        ? "mobile"
        : !ua.device.type && ua.os.name && ua.browser.name
          ? "desktop"
          : "unknown";
  return {
    device,
    browser: ua.browser.name?.slice(0, 80),
    browserVersion: ua.browser.version?.slice(0, 40),
    os: ua.os.name?.slice(0, 80),
    osVersion: ua.os.version?.slice(0, 40),
  };
}
