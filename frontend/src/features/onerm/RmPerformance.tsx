// One RM Analytics: RM performance (quantity vs quality matrix + peer benchmark).
// Data: fetched from the backend /api/v1/rm/performance/.
import { useMemo, useState } from 'react';
import { COLORS, ApiNotice } from '../../components/ui';
import { Section, SubPanel, DataTable, Extremes } from '../../components/charts';
import { useApiData } from '../../lib/api';

// Quadrants split at the peer median of plafond booked (quantity) and arrears (quality)
type QuadKey = 'hiLo' | 'hiHi' | 'loHi' | 'loLo';
const QUADS: Record<QuadKey, { label: string; color: string; tint: string }> = {
  hiLo: { label: 'High volume, low arrears', color: COLORS.green, tint: '#e6f0e9' },
  hiHi: { label: 'High volume, high arrears', color: COLORS.red, tint: '#f7e2df' },
  loHi: { label: 'Low volume, high arrears', color: COLORS.orange, tint: '#faeedd' },
  loLo: { label: 'Low volume, low arrears', color: COLORS.slate, tint: '#eef0f2' },
};
const QUAD_ORDER: QuadKey[] = ['hiHi', 'loHi', 'hiLo', 'loLo'];

// Metrics compared with the peer average. Higher = worse for all of them.
const METRICS = [
  { key: 'arrears', label: 'Arrears (DPD 1+)' },
  { key: 'npl', label: 'NPL' },
  { key: 'ltv80', label: 'LTV > 80%' },
  { key: 'priceExc', label: 'Price exception' },
];
const FLAG_Z = 1; // flagged when more than 1 standard deviation above the peer average

const median = (arr: number[]) => {
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const mean = (arr: number[]) => arr.reduce((s, x) => s + x, 0) / (arr.length || 1);
const sd = (arr: number[]) => {
  const m = mean(arr);
  return Math.sqrt(mean(arr.map((x) => (x - m) ** 2))) || 1;
};

/* ---------- Scatter: plafond booked vs arrears ---------- */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function QuadrantScatter({ rows, xMed, yMed, active, onPick }: { rows: any[]; xMed: number; yMed: number; active: QuadKey | null; onPick: (q: QuadKey | null) => void }) {
  const W = 640;
  const H = 360;
  const pad = { l: 52, r: 16, t: 14, b: 42 };
  const xMax = rows.length ? Math.max(...rows.map((r) => r.plafonB)) * 1.05 || 1 : 1;
  const yMax = rows.length ? Math.max(...rows.map((r) => r.arrears)) * 1.08 || 1 : 1;
  const x = (v: number) => pad.l + (v / xMax) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / yMax) * (H - pad.t - pad.b);
  const xm = x(xMed);
  const ym = y(yMed);
  const L = pad.l;
  const R = W - pad.r;
  const T = pad.t;
  const B = H - pad.b;
  const areas = {
    loHi: [L, T, xm - L, ym - T],
    hiHi: [xm, T, R - xm, ym - T],
    loLo: [L, ym, xm - L, B - ym],
    hiLo: [xm, ym, R - xm, B - ym],
  };
  const ticks = (max: number) => [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="vbars-svg" role="img" aria-label="Quantity vs quality matrix">
      {(Object.entries(areas) as [QuadKey, number[]][]).map(([q, [ax, ay, aw, ah]]) => (
        <g key={q} className="quad-area" onClick={() => onPick(q)}>
          <rect x={ax} y={ay} width={aw} height={ah} fill={QUADS[q].tint} opacity={active && active !== q ? 0.35 : 1} />
          <text
            x={q.startsWith('hi') ? ax + aw - 8 : ax + 8}
            y={q.endsWith('Hi') ? ay + 16 : ay + ah - 8}
            textAnchor={q.startsWith('hi') ? 'end' : 'start'}
            className="quad-label"
            fill={QUADS[q].color}
          >
            {QUADS[q].label}
          </text>
        </g>
      ))}
      {ticks(xMax).map((t) => (
        <text key={'x' + t} x={x(t)} y={B + 16} textAnchor="middle" className="vbar-text">{t.toFixed(0)}</text>
      ))}
      {ticks(yMax).map((t) => (
        <text key={'y' + t} x={L - 8} y={y(t) + 4} textAnchor="end" className="vbar-text">{t.toFixed(0)}%</text>
      ))}
      <text x={(L + R) / 2} y={H - 4} textAnchor="middle" className="vbar-text axis-title">Plafond booked (Rp B) → more volume</text>
      <text x={14} y={(T + B) / 2} textAnchor="middle" className="vbar-text axis-title" transform={`rotate(-90 14 ${(T + B) / 2})`}>
        Arrears, % of outstanding → worse quality
      </text>
      {rows.map((r) => (
        <circle
          key={r.code}
          cx={x(r.plafonB)}
          cy={y(r.arrears)}
          r="4.5"
          fill={QUADS[r.quad as QuadKey].color}
          opacity={active && active !== r.quad ? 0.15 : 0.85}
          stroke="#fff"
          strokeWidth="1"
        >
          <title>{`${r.code}: Rp ${r.plafonB.toFixed(1)} B booked, ${r.arrears.toFixed(1)}% arrears, ${r.accounts} loans`}</title>
        </circle>
      ))}
    </svg>
  );
}

/* ---------- Section ---------- */

export function RmPerformance({ area }: { area: string }) {
  const [quad, setQuad] = useState<QuadKey | null>(null);
  const [sortKey, setSortKey] = useState('flags');
  const { data: rmPerfData, loading, error, reload } = useApiData('/api/v1/rm/performance/');

  const v = useMemo(() => {
    const raw = rmPerfData?.areas?.[area] || [];
    if (!raw.length) {
      return {
        rows: [],
        xMed: 0,
        yMed: 0,
        stats: Object.fromEntries(METRICS.map((m) => [m.key, { mean: 0, sd: 1 }])),
        counts: Object.fromEntries(QUAD_ORDER.map((q) => [q, 0])),
      };
    }
    const xMed = median(raw.map((r: any) => r.plafonB));
    const yMed = median(raw.map((r: any) => r.arrears));
    const stats = Object.fromEntries(METRICS.map((m) => {
      const vals = raw.map((r: any) => r[m.key]);
      return [m.key, { mean: mean(vals), sd: sd(vals) }];
    }));
    const rows = raw.map((r: any) => {
      const q = (r.plafonB >= xMed ? 'hi' : 'lo') + (r.arrears > yMed ? 'Hi' : 'Lo');
      const z = Object.fromEntries(METRICS.map((m) => [m.key, (r[m.key] - stats[m.key].mean) / stats[m.key].sd]));
      const flags = METRICS.filter((m) => z[m.key] > FLAG_Z).length;
      return { ...r, quad: q, z, flags };
    });
    const counts = Object.fromEntries(QUAD_ORDER.map((q) => [q, rows.filter((r: any) => r.quad === q).length]));
    return { rows, xMed, yMed, stats, counts };
  }, [rmPerfData, area]);

  if (!rmPerfData) {
    return (
      <Section title="RM performance">
        <ApiNotice loading={loading} error={error} onRetry={reload} />
      </Section>
    );
  }

  const peerLabel = area === 'All areas' ? 'Bank average' : 'Region average';
  const shown = v.rows
    .filter((r: any) => !quad || r.quad === quad)
    .sort((a: any, b: any) =>
      sortKey === 'flags'
        ? b.flags - a.flags || b.arrears - a.arrears
        : sortKey === 'plafonB'
          ? b.plafonB - a.plafonB
          : b[sortKey] - a[sortKey]);
  const pick = (q: QuadKey | null) => setQuad(quad === q ? null : q);
  const hidden = rmPerfData.hidden?.[area] || 0;

  const metricCol = (m: any) => ({
    key: m.key,
    label: m.label,
    format: (x: any) => (
      <span>
        {x.toFixed(1)}%
        <span className="vs-avg">{x - v.stats[m.key].mean >= 0 ? '+' : ''}{(x - v.stats[m.key].mean).toFixed(1)}</span>
      </span>
    ),
    heat: (_x: any, r: any) => (r.z[m.key] > FLAG_Z ? 'bad' : r.z[m.key] < -FLAG_Z ? 'good' : null),
  });

  return (
    <Section title="RM performance">
      <p className="panel-sub">
        {v.rows.length} RMs (Sales RCS) with at least {rmPerfData.minAccounts} loans in {area === 'All areas' ? 'the bank' : area}
        {hidden ? `; ${hidden} RMs with fewer loans here are not shown` : ''}. Mortgage extract, position {rmPerfData.asOf}.
      </p>

      <div className="grid-2-1">
        <SubPanel
          title="Quantity vs quality"
          subtitle={`Each dot is one RM. Quadrants split at the ${peerLabel.toLowerCase().replace('average', 'median')}: Rp ${v.xMed.toFixed(1)} B booked, ${v.yMed.toFixed(1)}% arrears. Click a quadrant to filter the table.`}
        >
          <QuadrantScatter rows={v.rows} xMed={v.xMed} yMed={v.yMed} active={quad} onPick={pick} />
          <Extremes items={v.rows} labelKey="code" valueKey="arrears" format={(x) => `${x.toFixed(1)}% arrears`} />
        </SubPanel>
        <div className="quad-cards">
          {QUAD_ORDER.map((q) => (
            <button
              key={q}
              className={'quad-card' + (quad === q ? ' quad-card-on' : '')}
              style={{ borderLeftColor: QUADS[q].color }}
              onClick={() => pick(q)}
            >
              <span className="quad-card-value" style={{ color: QUADS[q].color }}>{v.counts[q]}</span>
              <span className="quad-card-label">{QUADS[q].label}</span>
              {q === 'hiHi' && <span className="quad-card-note">Review first: large books with weak quality</span>}
            </button>
          ))}
        </div>
      </div>

      <SubPanel
        title="Peer benchmark"
        subtitle={`Each RM compared with the ${peerLabel.toLowerCase()}. Small number = difference in percentage points. Red: more than 1 standard deviation worse than peers; green: more than 1 better.`}
      >
        <div className="bench-toolbar">
          <label>
            Sort by{' '}
            <select value={sortKey} onChange={(e) => setSortKey(e.target.value)}>
              <option value="flags">Flags, then arrears</option>
              <option value="plafonB">Plafond booked</option>
              {METRICS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select>
          </label>
          {quad && (
            <button className="link-btn" onClick={() => setQuad(null)}>
              Showing: {QUADS[quad].label} ✕
            </button>
          )}
          <span className="bench-avg">
            {peerLabel}: {METRICS.map((m) => `${m.label} ${v.stats[m.key].mean.toFixed(1)}%`).join(' • ')}
          </span>
        </div>
        <div className="er-rank-wrap bench-wrap">
          <DataTable
            keyField="code"
            rows={shown}
            columns={[
              { key: 'code', label: 'RM (Sales RCS)', align: 'left' },
              {
                key: 'quad',
                label: 'Quadrant',
                align: 'left',
                format: (q: QuadKey) => <span className="quad-pill" style={{ color: QUADS[q].color, background: QUADS[q].tint }}>{QUADS[q].label}</span>,
              },
              { key: 'accounts', label: 'Loans' },
              { key: 'plafonB', label: 'Plafond booked (Rp B)', format: (x) => x.toFixed(1) },
              ...METRICS.map(metricCol),
              { key: 'flags', label: 'Flags', format: (x) => (x ? <strong>{x}</strong> : '0'), heat: (x) => (x >= 2 ? 'bad' : x === 1 ? 'warn' : null) },
            ]}
          />
        </div>
      </SubPanel>
    </Section>
  );
}
