/** Resolve public links independently of Docker's private request origin. */
export function downloadUrl(value: string, siteUrl = process.env.SITE_URL): URL {
  const clean = (s: string) => {
    if (!s || s !== s.trim() || /[\\\u0000-\u0020\u007f]/.test(s) || /%(?:0[0-9a-f]|1[0-9a-f]|7f|5c)/i.test(s)) throw new Error("Invalid download URL");
    return s;
  };
  const loopback = (host: string) => host === "localhost" || host.endsWith(".localhost") || host === "0.0.0.0" || host === "[::]" || host === "[::1]" || /^127\./.test(host);
  const publicBase = () => {
    if (!siteUrl) throw new Error("SITE_URL is required for internal downloads");
    const base = new URL(clean(siteUrl));
    if (!["http:", "https:"].includes(base.protocol) || base.username || base.password) throw new Error("Invalid SITE_URL");
    if (process.env.NODE_ENV === "production" && (base.protocol !== "https:" || loopback(base.hostname))) throw new Error("Production SITE_URL must be public HTTPS");
    return base;
  };
  clean(value);
  if (value.startsWith("//")) throw new Error("Protocol-relative downloads are not supported");
  const absolute = /^[a-z][a-z0-9+.-]*:/i.test(value);
  const url = absolute ? new URL(value) : new URL(value, publicBase());
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw new Error("Unsafe download URL");
  if (absolute && loopback(url.hostname)) {
    const base = publicBase();
    url.protocol = base.protocol; url.hostname = base.hostname; url.port = base.port;
  }
  return url;
}
