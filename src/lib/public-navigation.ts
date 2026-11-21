import type { Role } from "./session";

const portals = {
  ADMIN: ["Admin Portal", "/portal/admin"],
  EDITOR: ["NREN Editor Portal", "/portal"],
  APPROVER: ["NREN Approver Portal", "/portal"],
  VIEWER: ["Project Viewer Portal", "/portal/viewer"],
} as const satisfies Record<Role, readonly [string, string]>;

export function accountFor(user: { name: string; role: string } | null) {
  if (!user || !Object.hasOwn(portals, user.role)) return null;
  const [label, href] = portals[user.role as Role];
  return { name: user.name, label, href };
}
export type PublicAccount = ReturnType<typeof accountFor>;

const sections = [
  ["/about", "About"], ["/framework", "Framework"], ["/results", "Results"],
  ["/self-assessment", "Self-assessment"], ["/tools", "Tools"], ["/news", "News"],
  ["/contact", "Contact"],
];

function escapeText(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

const shield = `<svg viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="header-shield" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--brand)"/><stop offset="1" stop-color="var(--brand-2)"/></linearGradient></defs><path d="M20 2.5 5.5 8v10.4c0 9 6.1 16.2 14.5 19.1 8.4-2.9 14.5-10.1 14.5-19.1V8L20 2.5Z" fill="url(#header-shield)"/><path d="M20 5.6 8.4 10v8.4c0 7.3 4.8 13.2 11.6 15.8 6.8-2.6 11.6-8.5 11.6-15.8V10L20 5.6Z" fill="none" stroke="var(--brand-ink)" stroke-opacity="0.28" stroke-width="0.9"/><path d="M15.6 18.2v-2.6a4.4 4.4 0 0 1 8.8 0v2.6" fill="none" stroke="var(--brand-ink)" stroke-width="2.2" stroke-linecap="round"/><rect x="13.2" y="17.8" width="13.6" height="10.6" rx="2.4" fill="var(--brand-ink)"/><circle cx="20" cy="22.2" r="1.7" fill="url(#header-shield)"/><path d="M19.2 23.2h1.6l.5 2.9h-2.6z" fill="url(#header-shield)"/></svg>`;
function icon(paths: string) {
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}
const chevron = icon('<path d="m6 9 6 6 6-6"/>');
const panel = icon('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M9 9v12"/>');
const signOut = icon('<path d="M9 4H5v16h4m0-8h12m-4-4 4 4-4 4"/>');
const monitor = icon('<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/>');
const menu = icon('<path d="M4 6h16M4 12h16M4 18h16"/>');

// Shared first-paint markup for React pages and the Flask document returned by the proxy.
// Only the display name is user-controlled. All URLs and labels come from the maps above.
export function headerContent(path: string, account: PublicAccount) {
  const links = sections.map(([href, label]) => {
    const active = path === href || path.startsWith(href + "/") || (href === "/tools" && path.startsWith("/registry-checker"));
    return `<a href="${href}"${active ? ' aria-current="page"' : ""}>${label}</a>`;
  }).join("");
  const name = account && escapeText(account.name);
  const identity = account ? `
    <details class="nh-account">
      <summary title="${name}" aria-label="Account for ${name}"><span>${name}</span>${chevron}</summary>
      <div class="nh-popover">
        <strong class="nh-fullname">${name}</strong>
        <a href="${account.href}" class="nh-portal">${panel}${account.label}</a>
        <form action="/account/sign-out" method="post"><button type="submit">${signOut}Sign Out</button></form>
      </div>
    </details>` : '<a class="nh-login" href="/portal/login">Sign In</a>';
  return `<div class="nh-row">
    <a class="nh-logo" href="/">${shield}<span>APAC NREN<small>Cyber Readiness Benchmark</small></span></a>
    <nav class="nh-desktop" aria-label="Main">${links}</nav>
    <div class="nh-actions"><button type="button" id="theme-toggle" class="nh-icon" aria-label="Switch colour theme">${monitor}</button>
    ${identity}<details class="nh-mobile"><summary id="menu-toggle" class="nh-icon" aria-label="Navigation">${menu}</summary>
    <nav aria-label="Mobile navigation" class="nh-popover">${links}</nav></details></div>
  </div>`;
}
