// Building blocks for the audit-style pages (KPR audit, KPR collection, Personal Loan).
import { COLORS } from './components';

/* ---------- Formatting ---------- */

// Money is stored in Rp billion. Shows "Rp 842.2 B" or "Rp 6.26 T".
export const rp = (b) => (b >= 1000 ? `Rp ${(b / 1000).toFixed(2)} T` : `Rp ${b.toFixed(1)} B`);
export const pct = (v, d = 1) => `${Number(v).toFixed(d)}%`;
export const num = (v) => Number(v).toLocaleString('en-US');

// Colour a value against a benchmark (e.g. the portfolio average):
// clearly better = good, clearly worse = bad, otherwise warn. Higher = worse.
export const heatVsAvg = (avg) => (v) => (v <= avg * 0.9 ? 'good' : v >= avg * 1.15 ? 'bad' : 'warn');

/* ---------- Section frame ---------- */

export function Section({ n, title, sample, children }) {
  return (
    <section className="audit-section">
      <h2 className="audit-section-title">
        {n}. {title}
        {sample && <SampleTag text={sample === true ? undefined : sample} />}
      </h2>
      {children}
    </section>
  );
}

// Marks figures that do not come from the data extract yet.
export function SampleTag({ text = 'Sample data' }) {
  return (
    <span className="sample-tag" title="Not in the current data extract. Illustrative figures from the reference design.">
      {text}
    </span>
  );
}

export function SubPanel({ title, subtitle, sample, children, footnote }) {
  return (
    <div className="sub-panel">
      <div className="sub-panel-head">
        <h3>{title}</h3>
        {sample && <SampleTag />}
      </div>
      {subtitle && <p className="panel-sub">{subtitle}</p>}
      {children}
      {footnote && <p className="sub-footnote">{footnote}</p>}
    </div>
  );
}

/* ---------- Page tabs (KPR pages) ---------- */

export function PageTabs({ tabs, active, go }) {
  return (
    <div className="page-tabs" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.screen}
          role="tab"
          aria-selected={t.screen === active}
          className={'page-tab' + (t.screen === active ? ' page-tab-active' : '')}
          onClick={() => go(t.screen)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Region selector ---------- */

export function RegionSelect({ id, value, options, onChange, note }) {
  return (
    <div className="area-picker">
      <label htmlFor={id}>Region</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
      {note && <span className="area-note">{note}</span>}
    </div>
  );
}

/* ---------- Stacked 100% bar ---------- */

export function StackedBar({ segments, showExtremes = true }) {
  return (
    <div>
      <div className="stacked-bar">
        {segments.map((s) => (
          <div
            key={s.label}
            className="stacked-seg"
            style={{ width: s.value + '%', background: s.color }}
            title={`${s.label}: ${pct(s.value)}`}
          />
        ))}
      </div>
      <ul className="legend stacked-legend">
        {segments.map((s) => (
          <li key={s.label}>
            <span className="swatch" style={{ background: s.color }} />
            {s.label} <strong>{pct(s.value)}</strong>
          </li>
        ))}
      </ul>
      {showExtremes && <Extremes items={segments} format={(v) => pct(v)} />}
    </div>
  );
}

/* ---------- Highest / lowest line under a chart ---------- */

// items: [{ label, value }]. Shows the highest and lowest item with its value.
export function Extremes({ items, format = (v) => v, valueKey = 'value', labelKey = 'label' }) {
  if (!items || items.length < 2) return null;
  const sorted = [...items].sort((a, b) => b[valueKey] - a[valueKey]);
  const hi = sorted[0];
  const lo = sorted[sorted.length - 1];
  return (
    <p className="extremes">
      <span className="extreme-hi">▲ Highest: <strong>{hi[labelKey]} {format(hi[valueKey])}</strong></span>
      <span className="extreme-lo">▼ Lowest: <strong>{lo[labelKey]} {format(lo[valueKey])}</strong></span>
    </p>
  );
}

/* ---------- Vertical bars (monthly series), optional comparison line ---------- */

// items: [{ label, value, compare? }]. When compare values are given, a dashed line
// is drawn over the bars (e.g. same month last year).
export function VBars({
  items, format = (v) => v, height = 170, color = '#9fc4b4', lastColor = COLORS.orange,
  compareLabel, seriesLabel = 'This period', showExtremes = true,
}) {
  const W = 760;
  const top = 18;
  const bottom = 22;
  const plotH = height - top - bottom;
  const hasCompare = items.some((i) => i.compare != null);
  const max = Math.max(...items.map((i) => Math.max(i.value, i.compare ?? 0))) || 1;
  const slot = W / items.length;
  const barW = slot * 0.72;
  const y = (v) => top + plotH - (v / max) * plotH;
  const cx = (idx) => idx * slot + slot / 2;
  const line = items.map((i, idx) => `${idx ? 'L' : 'M'}${cx(idx)},${y(i.compare ?? 0)}`).join(' ');

  return (
    <div className="vbars-wrap">
      <svg viewBox={`0 0 ${W} ${height}`} className="vbars-svg" role="img" aria-label="Bar chart">
        {items.map((i, idx) => (
          <g key={i.label + idx}>
            <rect
              x={cx(idx) - barW / 2}
              y={y(i.value)}
              width={barW}
              height={Math.max(1, top + plotH - y(i.value))}
              rx="4"
              fill={idx === items.length - 1 ? lastColor : color}
            >
              <title>{`${i.label}: ${format(i.value)}${i.compare != null ? ` (${compareLabel}: ${format(i.compare)})` : ''}`}</title>
            </rect>
            {/* value inside the top of the bar, so it never collides with the comparison line */}
            {top + plotH - y(i.value) >= 18 ? (
              <text x={cx(idx)} y={y(i.value) + 14} textAnchor="middle" className="vbar-text vbar-text-in">{format(i.value)}</text>
            ) : (
              <text x={cx(idx)} y={y(i.value) - 5} textAnchor="middle" className="vbar-text">{format(i.value)}</text>
            )}
            <text x={cx(idx)} y={height - 6} textAnchor="middle" className="vbar-text">{i.label}</text>
          </g>
        ))}
        {hasCompare && (
          <g>
            <path d={line} fill="none" stroke={COLORS.navy} strokeWidth="2" strokeDasharray="6 4" />
            {items.map((i, idx) => (
              <circle key={idx} cx={cx(idx)} cy={y(i.compare ?? 0)} r="3.5" fill="#fff" stroke={COLORS.navy} strokeWidth="2">
                <title>{`${compareLabel}, ${i.label}: ${format(i.compare ?? 0)}`}</title>
              </circle>
            ))}
          </g>
        )}
      </svg>
      {hasCompare && (
        <ul className="legend chart-legend">
          <li><span className="swatch" style={{ background: color }} />{seriesLabel}</li>
          <li><span className="legend-dash" />{compareLabel}</li>
        </ul>
      )}
      {showExtremes && <Extremes items={items} format={format} />}
    </div>
  );
}

/* ---------- Horizontal bars on a track, optional benchmark marker ---------- */

// items: [{ label, value, color? }]. marker: { value, label } draws a dashed line on every
// track (e.g. the portfolio average) so each bar can be compared with it.
export function TrackBars({ items, max, format = (v) => v, colorFor, marker, showExtremes = true }) {
  const top = max ?? Math.max(...items.map((i) => i.value), marker ? marker.value : 0) * 1.2;
  const pos = (v) => Math.min(100, (v / top) * 100);
  return (
    <div>
      <div className="tbars">
        {items.map((i) => (
          <div key={i.label} className="tbar">
            <span className="tbar-label">{i.label}</span>
            <div className="tbar-track">
              <div className="tbar-fill" style={{ width: pos(i.value) + '%', background: COLORS[colorFor ? colorFor(i) : i.color || 'slate'] }} />
              {marker && <span className="tbar-marker" style={{ left: pos(marker.value) + '%' }} />}
            </div>
            <span className="tbar-value">{format(i.value)}</span>
          </div>
        ))}
      </div>
      {marker && (
        <ul className="legend chart-legend">
          <li><span className="legend-marker" />{marker.label}: <strong>{format(marker.value)}</strong></li>
        </ul>
      )}
      {showExtremes && <Extremes items={items} format={format} />}
    </div>
  );
}

/* ---------- Table with optional heat-coloured cells ---------- */

// columns: [{ key, label, align, format(v, row), heat(v, row) -> 'good' | 'warn' | 'bad' }]
export function DataTable({ columns, rows, keyField = 'name' }) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={c.align === 'left' ? 'al' : 'ar'}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[keyField]}>
              {columns.map((c) => {
                const v = r[c.key];
                const heat = c.heat ? c.heat(v, r) : null;
                return (
                  <td key={c.key} className={(c.align === 'left' ? 'al' : 'ar') + (heat ? ' heat-' + heat : '')}>
                    {c.format ? c.format(v, r) : v}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Roll-rate (migration) matrix ---------- */

// rows: [{ from, values: [..] }]. Cells to the right of the diagonal are deterioration.
export function RollMatrix({ cols, rows, badAt = 20 }) {
  return (
    <div className="table-wrap">
      <table className="data-table matrix">
        <thead>
          <tr>
            <th className="al">From \ To</th>
            {cols.map((c) => <th key={c} className="ar">{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={r.from}>
              <td className="al strong">{r.from}</td>
              {r.values.map((v, ci) => {
                let cls = '';
                if (ci === 0 && v > 0) cls = ' heat-good';
                else if (ci > ri && v >= badAt) cls = ' heat-bad';
                else if (ci > ri && v >= 1) cls = ' heat-warn';
                return <td key={ci} className={'ar' + cls}>{v.toFixed(1)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
