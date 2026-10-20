import { DOMAINS } from "@/lib/framework-data";

// Sequential scale for maturity 1..5. The number is always printed too,
// so colour is never the only signal.
const HEAT = ["var(--heat-1)", "var(--heat-2)", "var(--heat-3)", "var(--heat-4)", "var(--heat-5)"];

export function heatColor(level: number) {
  const i = Math.min(4, Math.max(0, Math.round(level) - 1));
  return HEAT[i];
}

export function LevelCell({ level }: { level: number | undefined }) {
  if (level === undefined) return <td className="text-center text-muted">–</td>;
  return (
    <td className="text-center font-semibold tabular-nums" style={{ background: heatColor(level) }}>
      {level.toFixed(1)}
    </td>
  );
}

export function Delta({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return <span className="text-muted">new</span>;
  if (Math.abs(value) < 0.05) return <span className="text-muted">±0</span>;
  const up = value > 0;
  return (
    <span className={up ? "font-semibold text-ok" : "font-semibold text-bad"}>
      {up ? "▲ +" : "▼ "}
      {value.toFixed(1)}
    </span>
  );
}

export function DomainBars({
  domains,
  previous,
}: {
  domains: Record<string, number>;
  previous?: Record<string, number>;
}) {
  return (
    <ul className="space-y-3">
      {DOMAINS.map((d) => {
        const v = domains[d.key] ?? 1;
        const p = previous?.[d.key];
        return (
          <li key={d.key}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">{d.name}</span>
              <span className="tabular-nums">
                <strong>{v.toFixed(1)}</strong>
                <span className="text-muted"> / 5</span>
                {p !== undefined && (
                  <span className="ml-2 text-xs">
                    <Delta value={v - p} />
                  </span>
                )}
              </span>
            </div>
            <div className="relative h-2.5 rounded-full bg-sunken">
              <div className="h-2.5 rounded-full bg-brand" style={{ width: `${(v / 5) * 100}%` }} />
              {p !== undefined && (
                <div
                  className="absolute -top-1 h-4 w-0.5 bg-ink/60"
                  style={{ left: `${(p / 5) * 100}%` }}
                  title={`Last year: ${p.toFixed(1)}`}
                />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Small multi-series line chart, server-rendered SVG (no JavaScript needed). */
export function TrendChart({
  series,
  years,
  height = 220,
}: {
  series: { name: string; values: Record<number, number>; emphasis?: boolean }[];
  years: number[];
  height?: number;
}) {
  const width = 640;
  const pad = { l: 36, r: 110, t: 12, b: 28 };
  const iw = width - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const x = (i: number) => pad.l + (years.length === 1 ? iw / 2 : (i / (years.length - 1)) * iw);
  const y = (v: number) => pad.t + ih - (v / 100) * ih;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label="Readiness Index by year">
      {[0, 25, 50, 75, 100].map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={pad.l + iw} y1={y(t)} y2={y(t)} stroke="var(--line)" />
          <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">
            {t}
          </text>
        </g>
      ))}
      {years.map((yr, i) => (
        <text key={yr} x={x(i)} y={height - 8} textAnchor="middle" fontSize="11" fill="var(--muted)">
          {yr}
        </text>
      ))}
      {series.map((s) => {
        const pts = years
          .map((yr, i) => (s.values[yr] !== undefined ? [x(i), y(s.values[yr])] : null))
          .filter(Boolean) as number[][];
        if (!pts.length) return null;
        const last = pts[pts.length - 1];
        const color = s.emphasis ? "var(--accent)" : "var(--brand)";
        return (
          <g key={s.name} opacity={s.emphasis ? 1 : 0.55}>
            <polyline
              points={pts.map((p) => p.join(",")).join(" ")}
              fill="none"
              stroke={color}
              strokeWidth={s.emphasis ? 3 : 1.5}
            />
            {pts.map((p, i) => (
              <circle key={i} cx={p[0]} cy={p[1]} r={s.emphasis ? 4 : 3} fill={color} />
            ))}
            <text x={last[0] + 8} y={last[1] + 4} fontSize="11" fill="var(--ink)" fontWeight={s.emphasis ? 700 : 400}>
              {s.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
