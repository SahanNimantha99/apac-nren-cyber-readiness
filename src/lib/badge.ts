import { overallLevel } from "./scoring-core";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Standalone SVG badge, used on scorecards and served at /badge/[slug]/[year] for embedding. */
export function badgeSvg(name: string, year: number, index: number) {
  const lvl = overallLevel(index);
  const pct = Math.max(0, Math.min(100, index));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 96" width="100%" font-family="system-ui,Segoe UI,Roboto,sans-serif">
  <rect width="300" height="96" rx="10" fill="#0b5c7a"/>
  <rect x="6" y="6" width="288" height="84" rx="7" fill="none" stroke="#ffffff" stroke-opacity="0.25"/>
  <text x="18" y="27" fill="#bfe3ef" font-size="10" font-weight="700" letter-spacing="1.2">APAC NREN CYBER READINESS</text>
  <text x="18" y="50" fill="#ffffff" font-size="18" font-weight="800">${year} Benchmark</text>
  <text x="18" y="70" fill="#e3f1f6" font-size="11">${esc(name.slice(0, 28))} · Level ${lvl.level} ${lvl.name}</text>
  <rect x="18" y="77" width="170" height="5" rx="2.5" fill="#ffffff" fill-opacity="0.25"/>
  <rect x="18" y="77" width="${(170 * pct) / 100}" height="5" rx="2.5" fill="#fbbf24"/>
  <circle cx="248" cy="48" r="32" fill="#ffffff"/>
  <text x="248" y="54" text-anchor="middle" fill="#0b5c7a" font-size="22" font-weight="800">${index.toFixed(0)}</text>
  <text x="248" y="68" text-anchor="middle" fill="#4b5b6e" font-size="9">/ 100</text>
</svg>`;
}
