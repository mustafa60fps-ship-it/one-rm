// Building blocks for the audit-style pages (KPR audit, KPR collection, Personal Loan).
import type { ReactNode } from 'react';
import { COLORS } from '../config/theme';
import { pct, type Heat } from '../lib/format';

/** How a number is shown in labels and tooltips. */
export type Fmt = (v: number) => string | number;
const plain: Fmt = (v) => v;

export interface ChartItem { label: string; value: number; color?: string; textColor?: string; compare?: number | null }

/* ---------- Section frame ---------- */

export function Section({ n, title, sample, tag, children }: {
  n?: ReactNode; title: ReactNode; sample?: boolean | string; tag?: ReactNode; children?: ReactNode;
}) {
  return (
    <section className="audit-section">
      <h2 className="audit-section-title">
        {n != null && `${n}. `}{title}
        {tag && <span className="section-tag">{tag}</span>}
        {sample && <SampleTag text={sample === true ? undefined : sample} />}
      </h2>
      {children}
    </section>
  );
}

// Shown where the source has no figure; nothing is made up.
export function NotInData({ needs }: { needs: string }) {
  return <p className="panel-sub">Not in data. Needs {needs}.</p>;
}

// Marks figures that do not come from the data extract yet.
export function SampleTag({ text = 'Sample data' }: { text?: string }) {
  return (
    <span className="sample-tag" title="Not in the current data extract. Illustrative figures from the reference design.">
      {text}
    </span>
  );
}

export function SubPanel({ title, subtitle, sample, children, footnote }: {
  title: ReactNode; subtitle?: ReactNode; sample?: boolean; children?: ReactNode; footnote?: ReactNode;
}) {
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

export function PageTabs<S extends string>({ tabs, active, go }: {
  tabs: { screen: S; label: ReactNode }[]; active: string; go: (screen: S) => void;
}) {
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

export function RegionSelect({ id, value, options, onChange, note }: {
  id: string; value: string; options: string[]; onChange: (v: string) => void; note?: ReactNode;
}) {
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

export function StackedBar({ segments, showExtremes = true }: { segments: ChartItem[]; showExtremes?: boolean }) {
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

/* ---------- Highest / lowest tag inside a legend ---------- */

// Returns '(Highest)' / '(Lowest)' for the item, or null. Used where the legend already lists every value.
export function extremeTag<T extends object>(items: T[] | undefined, item: T, valueKey = 'value') {
  const val = (x: T) => (x as Record<string, any>)[valueKey] as number;
  if (!items || items.length < 2) return null;
  const vals = items.map(val);
  const max = Math.max(...vals);
  const min = Math.min(...vals);
  if (max === min) return null;
  if (val(item) === max) return <span className="legend-tag legend-tag-hi">(Highest)</span>;
  if (val(item) === min) return <span className="legend-tag legend-tag-lo">(Lowest)</span>;
  return null;
}

/* ---------- Highest / lowest line under a chart ---------- */

// items: [{ label, value }]. Shows the highest and lowest item with its value.
export function Extremes<T extends object>({ items, format = plain, valueKey = 'value', labelKey = 'label' }: {
  items: T[] | undefined; format?: Fmt; valueKey?: string; labelKey?: string;
}) {
  if (!items || items.length < 2) return null;
  const sorted = ([...items] as Record<string, any>[]).sort((a, b) => b[valueKey] - a[valueKey]);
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
  items, format = plain, height = 170, color = '#9fc4b4', lastColor = COLORS.orange,
  compareLabel, seriesLabel = 'This period', showExtremes = true, compareColor = COLORS.navy,
}: {
  items: ChartItem[]; format?: Fmt; height?: number; color?: string; lastColor?: string;
  compareLabel?: string; seriesLabel?: string; showExtremes?: boolean; compareColor?: string;
}) {
  const W = 760;
  const top = 18;
  const bottom = 22;
  const plotH = height - top - bottom;
  const hasCompare = items.some((i) => i.compare != null);
  const max = Math.max(...items.map((i) => Math.max(i.value, i.compare ?? 0))) || 1;
  const slot = W / items.length;
  const barW = slot * 0.72;
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const cx = (idx: number) => idx * slot + slot / 2;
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
              fill={i.color || (idx === items.length - 1 ? lastColor : color)}
            >
              <title>{`${i.label}: ${format(i.value)}${i.compare != null ? ` (${compareLabel}: ${format(i.compare)})` : ''}`}</title>
            </rect>
            {/* value inside the top of the bar, so it never collides with the comparison line */}
            {top + plotH - y(i.value) >= 18 ? (
              <text x={cx(idx)} y={y(i.value) + 14} textAnchor="middle" className="vbar-text vbar-text-in" style={i.textColor ? { fill: i.textColor } : undefined}>{format(i.value)}</text>
            ) : (
              <text x={cx(idx)} y={y(i.value) - 5} textAnchor="middle" className="vbar-text">{format(i.value)}</text>
            )}
            <text x={cx(idx)} y={height - 6} textAnchor="middle" className="vbar-text">{i.label}</text>
          </g>
        ))}
        {hasCompare && (
          <g>
            <path d={line} fill="none" stroke={compareColor} strokeWidth="2" strokeDasharray="6 4" />
            {items.map((i, idx) => (
              <circle key={idx} cx={cx(idx)} cy={y(i.compare ?? 0)} r="3.5" fill="#fff" stroke={compareColor} strokeWidth="2">
                <title>{`${compareLabel}, ${i.label}: ${format(i.compare ?? 0)}`}</title>
              </circle>
            ))}
          </g>
        )}
      </svg>
      {hasCompare && (
        <ul className="legend chart-legend">
          <li><span className="swatch" style={{ background: color }} />{seriesLabel}</li>
          <li><span className="legend-dash" style={{ borderTopColor: compareColor }} />{compareLabel}</li>
        </ul>
      )}
      {showExtremes && <Extremes items={items} format={format} />}
    </div>
  );
}

/* ---------- Horizontal bars on a track, optional benchmark marker ---------- */

// items: [{ label, value, color? }]. marker: { value, label } draws a dashed line on every
// track (e.g. the portfolio average) so each bar can be compared with it.
export function TrackBars<T extends ChartItem>({ items, max, format = plain, colorFor, marker, showExtremes = true }: {
  items: T[]; max?: number; format?: Fmt; colorFor?: (i: T) => string;
  marker?: { value: number; label: ReactNode } | null; showExtremes?: boolean;
}) {
  const top = max ?? Math.max(...items.map((i) => i.value), marker ? marker.value : 0) * 1.2;
  const pos = (v: number) => Math.min(100, (v / top) * 100);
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
export interface Column<T> {
  key: string; label: ReactNode; align?: 'left' | 'right';
  format?: (v: any, row: T & Record<string, any>) => ReactNode;
  heat?: (v: any, row: T & Record<string, any>) => Heat | null | undefined | false | '';
}

export function DataTable<T extends object>({ columns, rows, keyField = 'name' }: {
  columns: Column<T>[]; rows: T[]; keyField?: string;
}) {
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
            <tr key={(r as Record<string, any>)[keyField]}>
              {columns.map((c) => {
                const v = (r as Record<string, any>)[c.key];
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
export function RollMatrix({ cols, rows, badAt = 20 }: { cols: string[]; rows: { from: string; values: number[] }[]; badAt?: number }) {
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

/* ---------- Slicer (Excel-style filter buttons) ---------- */

// selected: Set of items. Clicking when everything is selected keeps only that item;
// otherwise it toggles. The clear button selects everything again.
export function Slicer({ title, items, selected, onChange }: {
  title: ReactNode; items: string[]; selected: Set<string>; onChange: (next: Set<string>) => void;
}) {
  const all = selected.size === items.length;
  const click = (item: string) => {
    let next: Set<string>;
    if (all) next = new Set([item]);
    else {
      next = new Set(selected);
      if (next.has(item)) next.delete(item);
      else next.add(item);
      if (next.size === 0) next = new Set(items);
    }
    onChange(next);
  };
  return (
    <div className="slicer">
      <div className="slicer-head">
        <span>{title}</span>
        <button className="slicer-clear" title="Clear filter" disabled={all} onClick={() => onChange(new Set(items))}>
          Clear
        </button>
      </div>
      <div className="slicer-items">
        {items.map((it) => (
          <button
            key={it}
            className={'slicer-item' + (selected.has(it) ? ' slicer-on' : '')}
            aria-pressed={selected.has(it)}
            onClick={() => click(it)}
          >
            {it}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------- Line chart with a label on every point ---------- */

export function LineTrend({ points, format = plain, height = 200, color = COLORS.red, showExtremes = true }: {
  points: ChartItem[]; format?: Fmt; height?: number; color?: string; showExtremes?: boolean;
}) {
  const W = 640;
  const pad = { l: 40, r: 40, t: 26, b: 26 };
  const vals = points.map((p) => p.value);
  const max = Math.max(...vals) || 1;
  const min = Math.min(...vals);
  const lo = Math.max(0, min - (max - min) * 0.6);
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, points.length - 1);
  const y = (v: number) => pad.t + ((max - v) * (height - pad.t - pad.b)) / (max - lo || 1);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ');
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${height}`} className="vbars-svg" role="img" aria-label="Line chart">
        <path d={d} fill="none" stroke={color} strokeWidth="2.5" />
        {points.map((p, i) => (
          <g key={p.label}>
            <circle cx={x(i)} cy={y(p.value)} r="4.5" fill={color} />
            <text x={x(i)} y={y(p.value) - 10} textAnchor="middle" className="vbar-text line-value">{format(p.value)}</text>
            <text x={x(i)} y={height - 6} textAnchor="middle" className="vbar-text">{p.label}</text>
          </g>
        ))}
      </svg>
      {showExtremes && <Extremes items={points} format={format} />}
    </div>
  );
}

/* ---------- Donut chart with % labels ---------- */

// format: how values appear in the legend and highest/lowest line (default keeps the ER dashboard wording)
export function DonutChart({ items, colors, showExtremes = true, format = (v) => `${v} ER`, showValues = false }: {
  items: ChartItem[]; colors: string[]; showExtremes?: boolean; format?: Fmt; showValues?: boolean;
}) {
  const total = items.reduce((s, i) => s + i.value, 0);
  const r = 70;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="donut-chart">
      {total === 0 ? (
        <p className="panel-sub">No ER in the current selection.</p>
      ) : (
        <svg viewBox="0 0 220 220" className="donut-svg" role="img" aria-label="Donut chart">
          {items.map((it, idx) => {
            const len = (it.value / total) * c;
            const mid = ((acc + len / 2) / c) * 2 * Math.PI - Math.PI / 2;
            const seg = (
              <g key={it.label}>
                <circle
                  cx="110" cy="110" r={r} fill="none" stroke={colors[idx % colors.length]} strokeWidth="38"
                  strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-acc} transform="rotate(-90 110 110)"
                >
                  <title>{`${it.label}: ${it.value}`}</title>
                </circle>
                {it.value / total >= 0.04 && (
                  <text x={110 + r * Math.cos(mid)} y={114 + r * Math.sin(mid)} textAnchor="middle" className="donut-pct">
                    {Math.round((it.value / total) * 100)}%
                  </text>
                )}
              </g>
            );
            acc += len;
            return seg;
          })}
        </svg>
      )}
      <ul className="legend chart-legend">
        {items.map((it, idx) => (
          <li key={it.label}>
            <span className="swatch" style={{ background: colors[idx % colors.length] }} />
            {it.label}
            {showValues && <strong>{format(it.value)}</strong>}
            {showValues && showExtremes && extremeTag(items, it)}
          </li>
        ))}
      </ul>
      {showExtremes && !showValues && total > 0 && <Extremes items={items} format={format} />}
    </div>
  );
}

/* ---------- Single bar split into parts, labelled with counts ---------- */

// items: [{ label, value, color }]. One horizontal bar; each part shows its count and share.
export function SplitBar({ items, format = plain, showExtremes = true }: { items: ChartItem[]; format?: Fmt; showExtremes?: boolean }) {
  const total = items.reduce((s, i) => s + i.value, 0) || 1;
  return (
    <div>
      <div className="split-bar">
        {items.map((i) => {
          const share = (i.value / total) * 100;
          return (
            <div key={i.label} className="split-seg" style={{ width: share + '%', background: i.color }} title={`${i.label}: ${format(i.value)} (${share.toFixed(0)}%)`}>
              {share >= 4 && <span>{share.toFixed(0)}%</span>}
            </div>
          );
        })}
      </div>
      <ul className="legend chart-legend">
        {items.map((i) => (
          <li key={i.label}>
            <span className="swatch" style={{ background: i.color }} />
            {i.label} <strong>{format(i.value)}</strong>
            {showExtremes && extremeTag(items, i)}
          </li>
        ))}
      </ul>
    </div>
  );
}
