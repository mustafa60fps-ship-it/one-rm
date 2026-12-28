import { useState, type ReactNode } from 'react';
import { COLORS } from '../config/theme';

export { COLORS };

export interface Kpi { label: string; value: ReactNode; note?: ReactNode; color: string }
export interface ValueItem { label: string; value: number; color?: string }

/* ---------- Page frame ---------- */

export function Page({ title, subtitle, backLabel, onBack, children }: {
  title: ReactNode; subtitle?: ReactNode; backLabel?: ReactNode; onBack?: () => void; children?: ReactNode;
}) {
  return (
    <div className="page">
      <div className="page-topbar" />
      <div className="page-inner">
        <div className="page-brand">
          <span className="brand-name">CA Platform</span>
          <span className="brand-tag">Consumer Analytics</span>
        </div>
        <div className="page-head">
          <div>
            <h1>{title}</h1>
            {subtitle && <p className="subtitle">{subtitle}</p>}
          </div>
          {onBack && (
            <button className="link-btn" onClick={onBack}>
              <span aria-hidden>‹</span> {backLabel}
            </button>
          )}
        </div>
        {children}
        <p className="footnote">Connected to the Analytics API</p>
      </div>
    </div>
  );
}

/* ---------- API loading / error notice ---------- */

export function ApiNotice({ loading, error, onRetry, source, sourceMode }: {
  loading?: boolean; error?: string | null; onRetry?: () => void; source?: string; sourceMode?: string;
}) {
  if (error) {
    return (
      <div className="api-banner api-banner-error" role="alert">
        <span>
          No data loaded: <strong>{error}</strong> If the API is not running, start it with: npm run api (port 8000).
        </span>
        {onRetry && (
          <button className="link-btn" onClick={onRetry}>
            Retry
          </button>
        )}
      </div>
    );
  }
  if (loading) {
    return <div className="api-banner">Loading data from the backend…</div>;
  }
  if (source) {
    return (
      <div className="api-source-pill">
        Source: <strong>{source}</strong> ({sourceMode === 'sqlserver' ? 'SQL Server' : sourceMode === 'db' ? 'PostgreSQL / DB' : 'Excel'})
      </div>
    );
  }
  return null;
}

/* ---------- Filter chips ---------- */

export function FilterChips({ items }: { items: string[] }) {
  const [active, setActive] = useState(items[0]);
  return (
    <div className="chips">
      {items.map((item) => (
        <button
          key={item}
          className={'chip' + (item === active ? ' chip-active' : '')}
          onClick={() => setActive(item)}
        >
          {item}
        </button>
      ))}
    </div>
  );
}

/* ---------- KPI tiles ---------- */

export function KpiRow({ items }: { items: Kpi[] }) {
  return (
    <div className="kpi-row" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map((k) => (
        <div key={k.label} className="kpi" style={{ borderLeftColor: COLORS[k.color] }}>
          <div className="kpi-label">{k.label}</div>
          <div className="kpi-value">{k.value}</div>
          <div className="kpi-note">{k.note}</div>
        </div>
      ))}
    </div>
  );
}

/* ---------- Panel ---------- */

export function Panel({ title, subtitle, children, footer }: {
  title: ReactNode; subtitle?: ReactNode; children?: ReactNode; footer?: ReactNode;
}) {
  return (
    <section className="panel">
      <h3>{title}</h3>
      {subtitle && <p className="panel-sub">{subtitle}</p>}
      <div className="panel-body">{children}</div>
      {footer}
    </section>
  );
}

/* ---------- Horizontal bars ---------- */

// mode "funnel": bars scaled to the largest value, label printed inside the bar
// mode "track":  bars sit on a grey track, value printed at the end
// showConversion: (funnel) prints each stage as a % of the stage before it
// target: draws a thin marker line at that value on every bar
export function HBars({ items, mode = 'funnel', max, format = (v) => v.toLocaleString('en-US'), colorFor, showConversion, target }: {
  items: ValueItem[]; mode?: 'funnel' | 'track'; max?: number; format?: (v: number) => string;
  colorFor?: (i: ValueItem) => string; showConversion?: boolean; target?: number;
}) {
  const top = max ?? Math.max(...items.map((i) => i.value));
  return (
    <div className={'hbars hbars-' + mode}>
      {items.map((i, idx) => {
        const pct = Math.min(100, (i.value / top) * 100);
        const color = COLORS[colorFor ? colorFor(i) : i.color ?? 'slate'];
        const prev = items[idx - 1];
        return (
          <div key={i.label} className="hbar" title={`${i.label}: ${format(i.value)}`}>
            <span className="hbar-label">{i.label}</span>
            <div className="hbar-track">
              <div className="hbar-fill" style={{ width: pct + '%', background: color }}>
                {mode === 'funnel' && <span className="hbar-inner">{format(i.value)}</span>}
              </div>
              {target != null && (
                <span className="hbar-target" style={{ left: (target / top) * 100 + '%' }} title={`Target: ${format(target)}`} />
              )}
            </div>
            {mode === 'track' && <span className="hbar-value">{format(i.value)}</span>}
            {showConversion && (
              // The first stage has nothing before it, so it gets an empty cell to keep bars aligned
              <span className="hbar-conv" title={prev ? `${i.label} as % of ${prev.label}` : undefined}>
                {prev ? Math.round((i.value / prev.value) * 100) + '%' : ''}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Line chart (SVG) ---------- */

// Picks a "round" gap between gridlines (1, 2, 5, 10, 20 ...) for a given range.
function niceStep(range: number, lines = 5) {
  const raw = range / lines;
  const power = 10 ** Math.floor(Math.log10(raw));
  const n = raw / power;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * power;
}

export function LineChart({ points, height = 220 }: { points: { m: string; v: number }[]; height?: number }) {
  const w = 640;
  const pad = { l: 44, r: 20, t: 22, b: 28 };
  const vals = points.map((p) => p.v);
  const min = Math.min(...vals) - 1;
  const max = Math.max(...vals) + 1;
  const x = (i: number) => pad.l + (i * (w - pad.l - pad.r)) / (points.length - 1);
  const y = (v: number) => pad.t + ((max - v) * (height - pad.t - pad.b)) / (max - min);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.v)}`).join(' ');

  // Horizontal gridlines at round values inside the visible range
  const step = niceStep(max - min);
  const ticks: number[] = [];
  for (let t = Math.ceil(min / step) * step; t <= max; t += step) ticks.push(t);

  const lastIdx = points.length - 1;
  const last = points[lastIdx];

  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="line-chart" role="img" aria-label="Portfolio trend">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke={COLORS.track} />
          <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="axis-label">{t}</text>
        </g>
      ))}
      <path d={d} fill="none" stroke={COLORS.red} strokeWidth="2" />
      {points.map((p, i) => (
        <g key={p.m}>
          <circle cx={x(i)} cy={y(p.v)} r={i === lastIdx ? 5 : 3.5} fill={COLORS.red}>
            <title>{`${p.m}: Rp ${p.v} T`}</title>
          </circle>
          <text x={x(i)} y={height - 6} textAnchor="middle" className="axis-label">
            {p.m}
          </text>
        </g>
      ))}
      {/* Latest value, labelled so the "as of" month can be read without hovering */}
      <text x={x(lastIdx)} y={y(last.v) - 12} textAnchor="end" className="point-label">{last.v}</text>
    </svg>
  );
}

/* ---------- Donut (SVG) ---------- */

export function Donut({ items, centerValue, centerLabel }: { items: ValueItem[]; centerValue: ReactNode; centerLabel: ReactNode }) {
  const r = 70;
  const c = 2 * Math.PI * r;
  const total = items.reduce((s, i) => s + i.value, 0);
  let offset = 0;
  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 200 200" className="donut" role="img" aria-label="LTV mix">
        {items.map((i) => {
          const len = (i.value / total) * c;
          const seg = (
            <circle
              key={i.label}
              cx="100" cy="100" r={r}
              fill="none"
              stroke={COLORS[i.color ?? 'slate']}
              strokeWidth="18"
              strokeDasharray={`${len - 3} ${c - len + 3}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 100 100)"
            >
              <title>{`${i.label}: ${i.value}%`}</title>
            </circle>
          );
          offset += len;
          return seg;
        })}
        <text x="100" y="100" textAnchor="middle" className="donut-value">{centerValue}</text>
        <text x="100" y="120" textAnchor="middle" className="donut-label">{centerLabel}</text>
      </svg>
      <ul className="legend">
        {items.map((i) => (
          <li key={i.label}>
            <span className="swatch" style={{ background: COLORS[i.color ?? 'slate'] }} />
            {i.label}
            <span className="legend-value">{i.value}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Ranked action list ---------- */

export interface ActionItem { title: string; sub: ReactNode; value?: ReactNode }

export function ActionList({ items }: { items: ActionItem[] }) {
  return (
    <ol className="actions">
      {items.map((a, idx) => (
        <li key={a.title}>
          <span className={'rank' + (idx === 0 ? ' rank-first' : '')}>{idx + 1}</span>
          <div className="action-text">
            <div className="action-title">{a.title}</div>
            <div className="action-sub">{a.sub}</div>
          </div>
          {a.value && <span className="action-value">{a.value}</span>}
        </li>
      ))}
    </ol>
  );
}

/* ---------- Icons ---------- */

export function Icon({ name }: { name: string }) {
  if (name === 'grid')
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="#fff">
        <rect x="5" y="5" width="6" height="6" rx="1" /><rect x="13" y="5" width="6" height="6" rx="1" />
        <rect x="5" y="13" width="6" height="6" rx="1" /><rect x="13" y="13" width="6" height="6" rx="1" />
      </svg>
    );
  if (name === 'search')
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#fff" strokeWidth="2.4">
        <circle cx="10" cy="10" r="5" /><path d="M14 14l5 5" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#fff" strokeWidth="2">
      <rect x="6" y="4" width="12" height="16" rx="1.5" /><path d="M9 9h6M9 13h6" />
    </svg>
  );
}
