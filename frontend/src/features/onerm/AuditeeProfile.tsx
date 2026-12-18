// One RM Analytics: "Auditee Profile" tab.
// Sections: CIF Breakdown, Property Breakdown, Condition Breakdown, Sales Performance, Booking Trend (As of),
// Monthly Booking Trend. Every figure is calculated from the One RM dataset
// (accounts.ts <- data/rmSampleData.ts <- backend/scripts/build_onerm_data.py).
// Amounts are shown in Rp Mio (million). Anything the dataset does not have is shown as "Not in data".
import { useMemo, useState, type ReactNode } from 'react';
import { SAMPLE_META } from './data/rmSampleData';
import { ACCOUNTS, PRODUCTS, type Account } from './accounts';
import { ONERM } from './data/rmRegionData';

const M = SAMPLE_META;
const PLAFOND = '#9b2a24';
const OUTSTANDING = '#b9b4ae';
const NPL_OS = '#e0675f';
const COUNT = '#7d1f24';
const LTV_TIERS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90].map((lo) => ({ label: `${lo}-${lo + 10}%`, lo: lo / 100, hi: (lo + 10) / 100 }));
// Outstanding per CIF, in Rp Mio (lower bound included)
const OS_TIERS = [
  { label: '< 250 Mio', lo: 0, hi: 250 },
  { label: '250 - 500 Mio', lo: 250, hi: 500 },
  { label: '500 Mio - 1 Bio', lo: 500, hi: 1000 },
  { label: '1 - 2 Bio', lo: 1000, hi: 2000 },
  { label: '2 - 3 Bio', lo: 2000, hi: 3000 },
  { label: '3 - 4 Bio', lo: 3000, hi: 4000 },
  { label: '4 - 5 Bio', lo: 4000, hi: 5000 },
  { label: '> 5 Bio', lo: 5000, hi: Infinity },
];
const DPD_ORDER = ['Current', '1-30', '31-60', '61-90', '91-120', '121-180', '>180'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TOP_N = 10;

const mio = (jt: number) => Math.round(jt).toLocaleString('en-US');
const num = (n: number) => n.toLocaleString('en-US');
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(2)}%` : '-');
const inPeriod = (a: Account) => a.openDate >= M.auditFrom && a.openDate <= M.auditTo;
const afterCode = (s: string) => (s && s.includes(' - ') ? s.slice(s.indexOf(' - ') + 3) : s); // "S33132 - Fitri" -> "Fitri"

// Totals for a group of accounts
interface Totals { accounts: number; plafond: number; os: number; nplOs: number; nplAccounts: number }

function agg(list: Account[]): Totals {
  let plafond = 0;
  let os = 0;
  let nplOs = 0;
  let nplAccounts = 0;
  list.forEach((a) => {
    plafond += a.plafondJt;
    os += a.osJt;
    if (a.npl) {
      nplOs += a.osJt;
      nplAccounts += 1;
    }
  });
  return { accounts: list.length, plafond, os, nplOs, nplAccounts };
}

type GroupKey = string | number;
interface Group<K extends GroupKey = string> extends Totals { key: K; first: Account }

// key: an Account field (string values) or a function returning the group key
function groupBy<K extends GroupKey = string>(list: Account[], key: keyof Account | ((a: Account) => K)): Group<K>[] {
  const m = new Map<K, Account[]>();
  list.forEach((a) => {
    const k = (typeof key === 'function' ? key(a) : a[key]) as K;
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(a);
  });
  return [...m.entries()].map(([k, v]) => ({ key: k, first: v[0], ...agg(v) }));
}

/* ---------- slicers ---------- */

function ChipSlicer({ title, options, value, onChange, note }: {
  title: string; options: string[]; value: string[]; onChange: (v: string[]) => void; note?: ReactNode;
}) {
  const toggle = (o: string) => onChange(value.includes(o) ? value.filter((v) => v !== o) : [...value, o]);
  return (
    <div className="ap-slicer">
      <div className="ap-slicer-head">
        <span>{title}</span>
        {value.length > 0 && <button type="button" onClick={() => onChange([])}>Clear</button>}
      </div>
      <div className="ap-chips">
        {options.map((o) => (
          <button key={o} type="button" className={'ap-chip' + (value.includes(o) ? ' is-on' : '')} onClick={() => toggle(o)}>
            {o}
          </button>
        ))}
      </div>
      {note && <p className="ap-slicer-note">{note}</p>}
    </div>
  );
}

type Period = 'asof' | 'audit';

function PeriodSlicer({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  return (
    <div className="ap-slicer ap-slicer-sm">
      <div className="ap-slicer-head"><span>Periode Audit / As of</span></div>
      <div className="ap-chips">
        <button type="button" className={'ap-chip' + (value === 'asof' ? ' is-on' : '')} onClick={() => onChange('asof')}>As of</button>
        <button type="button" className={'ap-chip' + (value === 'audit' ? ' is-on' : '')} onClick={() => onChange('audit')}>Period Audit</button>
      </div>
      <p className="ap-slicer-note">
        As of = active accounts (Status = 1) at {ONERM.systemDate}. Period Audit = opened 1 Sep 2025 to 31 Aug 2026
        (from Open_Date; the source column "Periode Audit/ As of" only holds "As Of").
      </p>
    </div>
  );
}

function BranchTypeNA() {
  return (
    <div className="ap-slicer ap-slicer-na ap-slicer-sm">
      <div className="ap-slicer-head"><span>Branch (Syariah/Konvensional)</span></div>
      <p className="ap-slicer-note">Not in data: the source has no Syariah/Konvensional column. Use Area = Syariah (KCS/KCPS branches, from the branch mapping).</p>
    </div>
  );
}

// One set of slicers per section (like the workbook): period (optional), product, city
type Filters = ReturnType<typeof useFilters>;

function useFilters(withPeriod: boolean) {
  const [period, setPeriod] = useState<Period>('asof');
  const [products, setProducts] = useState<string[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  return { withPeriod, period, setPeriod, products, setProducts, cities, setCities };
}

function Slicers({ f, cityOptions }: { f: Filters; cityOptions: string[] }) {
  const activeCities = f.cities.filter((c) => cityOptions.includes(c));
  return (
    <div className="ap-slicers">
      {f.withPeriod && <PeriodSlicer value={f.period} onChange={f.setPeriod} />}
      <BranchTypeNA />
      <ChipSlicer title="Product_Description" options={PRODUCTS} value={f.products} onChange={f.setProducts} />
      <ChipSlicer title="City" options={cityOptions} value={activeCities} onChange={f.setCities} note="From the branch mapping (not a column in the source)." />
    </div>
  );
}

// basis: 'asof' | 'audit' | undefined (= the section's own period slicer)
function applyFilters(list: Account[], f: Filters, cityOptions: string[], basis?: Period) {
  const b = basis || f.period;
  const activeCities = f.cities.filter((c) => cityOptions.includes(c)); // a city picked for another Area is ignored
  return list.filter(
    (a) => (b === 'asof' ? a.status === 'Aktif' : inPeriod(a))
      && (!f.products.length || f.products.includes(a.product))
      && (!activeCities.length || activeCities.includes(a.city)),
  );
}

function filterText(f: Filters, cityOptions: string[]) {
  const c = f.cities.filter((x) => cityOptions.includes(x));
  const parts: string[] = [];
  if (c.length) parts.push(c.length > 3 ? `${c.length} cities` : c.join(', '));
  if (f.products.length) parts.push(`${f.products.length} product${f.products.length > 1 ? 's' : ''}`);
  return parts.length ? ` • ${parts.join(' • ')}` : '';
}

interface Series { name: string; color: string }

function Legend({ series, extra }: { series: Series[]; extra?: ReactNode }) {
  return (
    <ul className="ap-legend">
      {series.map((s) => <li key={s.name}><i style={{ background: s.color }} />{s.name}</li>)}
      {extra && <li className="ap-legend-extra">{extra}</li>}
    </ul>
  );
}

/* ---------- charts (one axis; account count shown under each group instead of a second axis) ---------- */

// Vertical grouped bars: groups = [{ label, accounts, values: [..] }], series = [{ name, color }]
// width = the viewBox width; use about the card's real width so text stays at its normal size
// fmt / tip format the values (default Rp Mio); showCount=false hides the "n acct" line
interface BarGroup { label: string; accounts: number; values: number[] }
type Tip = (g: BarGroup, s: Series, v: number) => string;

function GroupedBars({ groups, series, height = 240, labelWidth = 0, width = 1000, fmt = mio, tip, showCount = true }: {
  groups: BarGroup[]; series: Series[]; height?: number; labelWidth?: number; width?: number;
  fmt?: (v: number) => string; tip?: Tip; showCount?: boolean;
}) {
  const W = Math.max(width, groups.length * (series.length * 30 + 30));
  const top = 22;
  const bottom = (labelWidth ? 56 : 42) - (showCount ? 0 : 14);
  const plotH = height - top - bottom;
  const max = Math.max(1, ...groups.flatMap((g) => g.values));
  const slot = W / Math.max(1, groups.length);
  const barW = Math.min(46, (slot * 0.78) / series.length - 4);
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const tipText: Tip = tip || ((g, s, v) => `${g.label} • ${s.name}: Rp ${mio(v)} Mio • ${num(g.accounts)} account${g.accounts === 1 ? '' : 's'}`);
  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="ap-svg" role="img" aria-label="Bar chart">
      <line x1="0" x2={W} y1={top + plotH} y2={top + plotH} stroke="#d8d2cb" />
      {groups.map((g, gi) => {
        const groupW = series.length * (barW + 4) - 4;
        const x0 = gi * slot + slot / 2 - groupW / 2;
        return (
          <g key={g.label}>
            {series.map((s, si) => {
              const v = g.values[si];
              const x = x0 + si * (barW + 4);
              const h = Math.max(v > 0 ? 2 : 0, top + plotH - y(v));
              return (
                <g key={s.name}>
                  <rect x={x} y={top + plotH - h} width={barW} height={h} rx="3" fill={s.color}>
                    <title>{tipText(g, s, v)}</title>
                  </rect>
                  <text x={x + barW / 2} y={top + plotH - h - 5} textAnchor="middle" className="ap-val">{fmt(v)}</text>
                </g>
              );
            })}
            {(() => {
              // long labels (names) wrap onto two lines
              const words = g.label.split(' ');
              const lines = g.label.length > 14 && words.length > 1
                ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')]
                : [g.label];
              return (
                <>
                  {lines.map((ln, li) => (
                    <text key={li} x={gi * slot + slot / 2} y={top + plotH + 15 + li * 13} textAnchor="middle" className="ap-cat">
                      {ln.length > 20 ? `${ln.slice(0, 19)}…` : ln}
                    </text>
                  ))}
                  {showCount && (
                    <text x={gi * slot + slot / 2} y={top + plotH + 15 + lines.length * 13 + 2} textAnchor="middle" className="ap-count">
                      {num(g.accounts)} acct
                    </text>
                  )}
                </>
              );
            })()}
          </g>
        );
      })}
    </svg>
  );
}

// Horizontal paired bars (Plafond + Outstanding) for City and Branch
function PairBars({ rows }: { rows: Group[] }) {
  const max = Math.max(1, ...rows.map((r) => r.plafond));
  return (
    <div className="ap-hbars">
      {rows.map((r) => (
        <div key={r.key} className="ap-hrow" title={`${r.key}: ${num(r.accounts)} accounts`}>
          <span className="ap-hlabel">
            {r.key || 'Empty in source'}
            <em>{num(r.accounts)} acct</em>
          </span>
          <span className="ap-hbar-pair">
            <span className="ap-hbar"><span style={{ width: `${(r.plafond / max) * 100}%`, background: PLAFOND }} /><b>{mio(r.plafond)}</b></span>
            <span className="ap-hbar"><span style={{ width: `${(r.os / max) * 100}%`, background: OUTSTANDING }} /><b>{mio(r.os)}</b></span>
          </span>
        </div>
      ))}
    </div>
  );
}

// Horizontal single bars: rows = [{ key, label, sub, value, tip }]
interface HBarRow { key?: GroupKey; label: string; sub?: ReactNode; value: number; tip?: string }

function HBars({ rows, fmt = mio, color = PLAFOND, labelWidth = 150 }: {
  rows: HBarRow[]; fmt?: (v: number) => string; color?: string; labelWidth?: number;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="ap-empty">No accounts in this selection.</p>;
  return (
    <div className="ap-hbars ap-hbars-single">
      {rows.map((r) => (
        <div key={r.key ?? r.label} className="ap-hrow" style={{ gridTemplateColumns: `${labelWidth}px 1fr` }} title={r.tip || r.label}>
          <span className="ap-hlabel">
            {r.label}
            {r.sub && <em>{r.sub}</em>}
          </span>
          <span className="ap-hbar"><span style={{ width: `${(r.value / max) * 100}%`, background: color }} /><b>{fmt(r.value)}</b></span>
        </div>
      ))}
    </div>
  );
}

// Donut: share of NPL outstanding in total outstanding
function NplDonut({ npl, total }: { npl: number; total: number }) {
  const share = total ? npl / total : 0;
  const R = 70;
  const C = 2 * Math.PI * R;
  return (
    <div className="ap-donut-wrap">
      <svg viewBox="0 0 200 200" className="ap-donut" role="img" aria-label={`NPL ${(share * 100).toFixed(1)}% of outstanding`}>
        <circle cx="100" cy="100" r={R} fill="none" stroke={OUTSTANDING} strokeWidth="34">
          <title>{`On Time: Rp ${mio(total - npl)} Mio`}</title>
        </circle>
        <circle
          cx="100" cy="100" r={R} fill="none" stroke={PLAFOND} strokeWidth="34"
          strokeDasharray={`${share * C} ${C}`} transform="rotate(-90 100 100)"
        >
          <title>{`NPL: Rp ${mio(npl)} Mio`}</title>
        </circle>
        <text x="100" y="98" textAnchor="middle" className="ap-donut-pct">{total ? `${(share * 100).toFixed(1)}%` : '-'}</text>
        <text x="100" y="118" textAnchor="middle" className="ap-donut-label">Kondisi NPL</text>
      </svg>
      <Legend series={[{ name: `On Time (Rp ${mio(total - npl)} Mio)`, color: OUTSTANDING }, { name: `NPL (Rp ${mio(npl)} Mio)`, color: PLAFOND }]} />
    </div>
  );
}

function Card({ title, sub, children, footnote, aside }: {
  title: ReactNode; sub?: ReactNode; children?: ReactNode; footnote?: ReactNode; aside?: ReactNode;
}) {
  return (
    <div className="ap-card">
      <div className="ap-card-head">
        <div>
          <h4>{title}</h4>
          {sub && <p className="ap-sub">{sub}</p>}
        </div>
        {aside}
      </div>
      {children}
      {footnote && <p className="ap-foot">{footnote}</p>}
    </div>
  );
}

function StatBox({ value, label, na }: { value: ReactNode; label: ReactNode; na?: boolean }) {
  return (
    <div className={'ap-stat' + (na ? ' is-na' : '')}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

// Product table used by both booking trend sections
function ProductTable({ list }: { list: Account[] }) {
  const rows = groupBy(list, 'product').sort((x, y) => y.plafond - x.plafond);
  const tot = agg(list);
  if (!rows.length) return <p className="ap-empty">No accounts in this selection.</p>;
  return (
    <div className="ap-table-wrap">
      <table className="ap-table">
        <thead>
          <tr>
            <th>Product Description</th>
            <th className="num">Plafond (Mio)</th>
            <th className="num">Outstanding (Mio)</th>
            <th className="num">Account Number</th>
            <th className="num">% of Plafond</th>
            <th className="num">NPL</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const share = tot.plafond ? r.plafond / tot.plafond : 0;
            return (
              <tr key={r.key}>
                <td>{r.key || 'Empty in source'}</td>
                <td className="num">{mio(r.plafond)}</td>
                <td className="num">{mio(r.os)}</td>
                <td className="num">{num(r.accounts)}</td>
                <td className="num ap-share"><span style={{ width: `${share * 100}%` }} /><b>{Math.round(share * 100)}%</b></td>
                <td className="num">{num(r.nplAccounts)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td>Total</td>
            <td className="num">{mio(tot.plafond)}</td>
            <td className="num">{mio(tot.os)}</td>
            <td className="num">{num(tot.accounts)}</td>
            <td className="num">100%</td>
            <td className="num">{num(tot.nplAccounts)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// "Total <area>" next to "Selected (Filter)"
function TotalVsSelected({ scope, total, sel }: { scope: string; total: Totals; sel: Totals }) {
  const rows = [
    ['Plafond', `${mio(total.plafond)} Mio`, `${mio(sel.plafond)} Mio`, pct(sel.plafond, total.plafond)],
    ['Outstanding', `${mio(total.os)} Mio`, `${mio(sel.os)} Mio`, pct(sel.os, total.os)],
    ['Account Number', num(total.accounts), num(sel.accounts), pct(sel.accounts, total.accounts)],
    ['NPL (Outstanding)', `${mio(total.nplOs)} Mio`, `${mio(sel.nplOs)} Mio`, pct(sel.nplOs, total.nplOs)],
  ];
  return (
    <div className="ap-compare">
      <div className="ap-compare-row ap-compare-head">
        <span />
        <span>Total {scope}</span>
        <span>Selected <i>(Filter)</i></span>
      </div>
      {rows.map(([k, t, s, p]) => (
        <div key={k} className="ap-compare-row">
          <span className="ap-compare-k">{k}</span>
          <span>{t}</span>
          <span>{s} <em>({p})</em></span>
        </div>
      ))}
    </div>
  );
}

const PO_SERIES = [{ name: 'Plafond', color: PLAFOND }, { name: 'Outstanding', color: OUTSTANDING }];
const countFmt = (v: number) => num(v);
const countTip: Tip = (g, _s, v) => `${g.label}: ${num(v)} account${v === 1 ? '' : 's'}`;

/* ---------- the tab ---------- */

export function AuditeeProfile({ region }: { region: string }) {
  const wholeBank = region === 'All areas';
  const scope = wholeBank ? 'All areas' : region;
  const inArea = useMemo(() => ACCOUNTS.filter((a) => wholeBank || a.region === region), [region, wholeBank]);
  const cityOptions = useMemo(() => [...new Set(inArea.map((a) => a.city).filter(Boolean))].sort(), [inArea]);

  const fCif = useFilters(true);
  const fProp = useFilters(false);
  const fCond = useFilters(true);
  const fSales = useFilters(false);
  const fBook = useFilters(false);
  const fMonth = useFilters(false);

  /* CIF Breakdown */
  const cifBase = applyFilters(inArea, fCif, cityOptions);
  const byCif = groupBy(cifBase, 'cif');
  const topCif = [...byCif].sort((x, y) => y.os - x.os).slice(0, TOP_N)
    .map((g) => ({ label: g.first.name || g.key, accounts: g.accounts, values: [g.os] }));
  const byCity = groupBy(cifBase, 'city').sort((x, y) => y.plafond - x.plafond);
  const byBranch = groupBy(cifBase, 'branch').sort((x, y) => y.plafond - x.plafond);
  const cbpOrder = [['N', 'No'], ['Y', 'Yes'], ['', 'Empty in source']];
  const byCbp = cbpOrder.map(([k, label]) => {
    const g = agg(cifBase.filter((a) => a.cbp === k));
    return { label, accounts: g.accounts, values: [g.plafond, g.os, g.nplOs] };
  });
  const total = agg(cifBase);
  const cifWithOs = byCif.filter((g) => g.os > 0);
  const osTiers = OS_TIERS.map((t) => ({
    label: t.label,
    value: cifWithOs.filter((g) => g.os >= t.lo && g.os < t.hi).length,
  }));
  const rateGroups = groupBy(cifBase.filter((a) => a.rate != null), (a) => Math.floor(a.rate!)).sort((x, y) => Number(x.key) - Number(y.key))
    .map((g) => ({ key: g.key, label: `${g.key}%`, value: g.accounts, tip: `${g.key}.00% to ${g.key}.99%: ${num(g.accounts)} accounts` }));
  const noRate = cifBase.filter((a) => a.rate == null).length;

  /* Property Breakdown (audit period only) */
  const propBase = applyFilters(inArea, fProp, cityOptions, 'audit');
  const primSec = groupBy(propBase, 'primSec').sort((x, y) => String(x.key).localeCompare(String(y.key)))
    .map((g) => ({ label: g.key || 'Empty in source', accounts: g.accounts, values: [g.plafond, g.os] }));
  const propType = groupBy(propBase, 'propType').sort((x, y) => y.plafond - x.plafond)
    .map((g) => ({ label: g.key || 'Empty in source', accounts: g.accounts, values: [g.plafond, g.os] }));
  const ltvTiers = LTV_TIERS.map((t) => {
    const g = agg(propBase.filter((a) => a.ltv != null && a.ltv >= t.lo && (a.ltv < t.hi || (t.hi === 1 && a.ltv <= 1))));
    return { label: t.label, accounts: g.accounts, values: [g.plafond, g.os] };
  });
  const noLtv = propBase.filter((a) => a.ltv == null).length;
  const propTotal = agg(propBase);

  /* Condition Breakdown */
  const condBase = applyFilters(inArea, fCond, cityOptions);
  const condTotal = agg(condBase);
  const nplBranches = groupBy(condBase, 'branch').filter((g) => g.nplOs > 0).sort((x, y) => y.nplOs - x.nplOs);
  const kolGroups = [1, 2, 3, 4, 5].map((k) => {
    const g = agg(condBase.filter((a) => a.kol === k));
    return { label: String(k), accounts: g.accounts, values: [g.os] };
  });
  const dpdGroups = DPD_ORDER.map((b) => {
    const n = condBase.filter((a) => a.dpdBucket === b).length;
    return { label: b, accounts: n, values: [n] };
  });

  /* Sales Performance (audit period only) */
  const salesBase = applyFilters(inArea, fSales, cityOptions, 'audit');
  const salesTotal = agg(salesBase);
  const referal = groupBy(salesBase, 'referal')
    .sort((x, y) => (parseInt(x.key, 10) || 999) - (parseInt(y.key, 10) || 999))
    .map((g) => ({ label: g.key || 'Empty in source', accounts: g.accounts, values: [g.plafond, g.os] }));
  const topSales = groupBy(salesBase.filter((a) => a.sales), 'sales').sort((x, y) => y.os - x.os).slice(0, TOP_N)
    .map((g) => ({
      key: g.key,
      label: `${afterCode(g.key)} | ${afterCode(g.first.salesBranch) || '-'}`,
      sub: `${num(g.accounts)} acct`,
      value: g.os,
      tip: `${g.key} | ${g.first.salesBranch}: Rp ${mio(g.os)} Mio`,
    }));
  const partnerRows = (code: string) => groupBy(salesBase.filter((a) => a.referal.startsWith(code) && a.developer), 'developer')
    .sort((x, y) => y.os - x.os)
    .map((g) => ({ key: g.key, label: g.key, sub: `${num(g.accounts)} acct`, value: g.os }));
  const agents = partnerRows('99 ');
  const developers = partnerRows('7 ');
  const PARTNER_MAX = 15;

  /* Booking Trend (As of) */
  const activeInArea = inArea.filter((a) => a.status === 'Aktif');
  const bookBase = applyFilters(inArea, fBook, cityOptions, 'asof');
  const firstYear = Math.min(2020, ...activeInArea.map((a) => +a.openDate.slice(0, 4)));
  const lastYear = Math.max(2021, ...activeInArea.map((a) => +a.openDate.slice(0, 4)));
  const yearBuckets = [{ label: `${firstYear} - 2020`, test: (y: number) => y <= 2020 }];
  for (let y = 2021; y <= lastYear; y += 1) yearBuckets.push({ label: String(y), test: (v) => v === y });
  const yearly = yearBuckets.map((b) => {
    const g = agg(bookBase.filter((a) => b.test(+a.openDate.slice(0, 4))));
    return { label: b.label, accounts: g.accounts, values: [g.plafond, g.os] };
  });

  /* Monthly Booking Trend (audit period only) */
  const monthBase = applyFilters(inArea, fMonth, cityOptions, 'audit');
  const months = [];
  for (let d = new Date(`${M.auditFrom}T00:00:00`); d <= new Date(`${M.auditTo}T00:00:00`); d.setMonth(d.getMonth() + 1)) {
    months.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}` });
  }
  const monthly = months.map((m) => {
    const g = agg(monthBase.filter((a) => a.openDate.startsWith(m.key)));
    return { label: m.label, accounts: g.accounts, values: [g.plafond, g.os] };
  });

  const periodText = (f: Filters) => (f.period === 'asof' ? `Active accounts at ${ONERM.systemDate}` : 'Accounts opened in the audit period');

  return (
    <section className="rmer-section">
      <div className="rmer-banner">
        <span className="rmer-banner-title">Auditee Profile Dashboard - Mortgage {scope}</span>
        <span className="rmer-banner-period">{M.period}</span>
      </div>

      {/* ---------------- CIF Breakdown ---------------- */}
      <div className="ap-divider"><span>CIF Breakdown</span></div>
      <Slicers f={fCif} cityOptions={cityOptions} />
      <p className="ap-summary">
        {periodText(fCif)} • {scope}{filterText(fCif, cityOptions)}:{' '}
        <b>{num(total.accounts)}</b> accounts, plafond <b>Rp {mio(total.plafond)} Mio</b>, outstanding <b>Rp {mio(total.os)} Mio</b>
      </p>

      <Card
        title={`Top ${TOP_N} CIF by Outstanding (in Mio)`}
        sub="Outstanding per CIF, highest first"
        footnote="In the source every CIF has exactly one account, so each CIF shows 1 account."
        aside={<StatBox value={num(byCif.length)} label="# of CIF" />}
      >
        <Legend series={[{ name: 'Outstanding', color: PLAFOND }]} extra="Number under each name = accounts" />
        {topCif.length ? <GroupedBars groups={topCif} series={[{ name: 'Outstanding', color: PLAFOND }]} labelWidth={1} /> : <p className="ap-empty">No accounts in this selection.</p>}
      </Card>

      <div className="ap-grid">
        <Card title="City (in Mio)" sub={`Top ${Math.min(TOP_N, byCity.length)} of ${byCity.length} by plafond`} footnote="City is read from the branch name (OneRM_Branch_Region_Mapping.xlsx); the source has no City column.">
          <Legend series={PO_SERIES} />
          <PairBars rows={byCity.slice(0, TOP_N)} />
        </Card>
        <Card title="Branch (in Mio)" sub={`Top ${Math.min(TOP_N, byBranch.length)} of ${byBranch.length} by plafond`}>
          <Legend series={PO_SERIES} />
          <PairBars rows={byBranch.slice(0, TOP_N)} />
        </Card>
      </div>

      <Card
        title="CBP Breakdown (in Mio)"
        sub="By CBP Flag. NPL Outstanding = outstanding of accounts with NPL FLAG = 1"
        footnote="CBP Flag is empty for accounts opened before 1 Jan 2025 (per the Data Dictionary); they are shown as 'Empty in source'. The meaning of CBP is not given in the source."
      >
        <Legend series={[...PO_SERIES, { name: 'NPL Outstanding', color: NPL_OS }]} extra="Number under each group = accounts" />
        <GroupedBars groups={byCbp} series={[...PO_SERIES, { name: 'NPL Outstanding', color: NPL_OS }]} />
      </Card>

      <div className="ap-grid">
        <Card
          title="Outstanding Tier (CIF Level)"
          sub="Number of CIF by total outstanding per CIF"
          footnote={cifWithOs.length < byCif.length
            ? `${num(byCif.length - cifWithOs.length)} CIF with 0 outstanding (paid off) are not in any tier.`
            : undefined}
        >
          <HBars rows={osTiers} fmt={countFmt} color={COUNT} labelWidth={120} />
        </Card>
        <Card
          title="Interest Rate Breakdown (Percentage)"
          sub="Number of accounts by Interest Rate, rounded down to a whole % (e.g. 5% = 5.00% to 5.99%)"
          footnote={noRate ? `${num(noRate)} accounts have no Interest Rate in the source.` : undefined}
        >
          <HBars rows={rateGroups} fmt={countFmt} color={OUTSTANDING} labelWidth={60} />
        </Card>
      </div>

      {/* ---------------- Property Breakdown ---------------- */}
      <div className="ap-divider"><span>Property Breakdown (Audit Period Only)</span></div>
      <div className="ap-slicers">
        <ChipSlicer title="Product_Description" options={PRODUCTS} value={fProp.products} onChange={fProp.setProducts} />
        <ChipSlicer title="City" options={cityOptions} value={fProp.cities.filter((c) => cityOptions.includes(c))} onChange={fProp.setCities} note="From the branch mapping (not a column in the source)." />
      </div>
      <p className="ap-summary">
        Opened 1 Sep 2025 to 31 Aug 2026 • {scope}{filterText(fProp, cityOptions)}: <b>{num(propTotal.accounts)}</b> accounts, plafond <b>Rp {mio(propTotal.plafond)} Mio</b>,
        outstanding <b>Rp {mio(propTotal.os)} Mio</b> (all statuses, paid-off accounts have 0 outstanding)
      </p>

      <div className="ap-grid">
        <Card title="Primary / Secondary Performance (in Mio)" sub="By Primary_Secondary">
          <Legend series={PO_SERIES} extra="Number under each group = accounts" />
          <GroupedBars groups={primSec} series={PO_SERIES} width={480} />
        </Card>
        <Card title="Property Type (in Mio)" sub="By Property Type">
          <Legend series={PO_SERIES} extra="Number under each group = accounts" />
          <GroupedBars groups={propType} series={PO_SERIES} width={480} />
        </Card>
      </div>

      <Card
        title="Performance based on LTV Tier (in Mio)"
        sub="By LTV, in 10% tiers"
        footnote={noLtv ? `${num(noLtv)} account${noLtv > 1 ? 's' : ''} in this selection have no LTV in the source and are not in any tier.` : undefined}
      >
        <Legend series={PO_SERIES} extra="Number under each tier = accounts" />
        <GroupedBars groups={ltvTiers} series={PO_SERIES} />
      </Card>

      {/* ---------------- Condition Breakdown ---------------- */}
      <div className="ap-divider"><span>Condition Breakdown</span></div>
      <Slicers f={fCond} cityOptions={cityOptions} />
      <p className="ap-summary">
        {periodText(fCond)} • {scope}{filterText(fCond, cityOptions)}: outstanding <b>Rp {mio(condTotal.os)} Mio</b>,
        NPL outstanding <b>Rp {mio(condTotal.nplOs)} Mio</b> ({num(condTotal.nplAccounts)} accounts with NPL FLAG = 1)
      </p>

      <div className="ap-card">
        <p className="ap-notes"><b>Notes</b> ▶ Outstanding NPL Amount | % of Branch Outstanding | % of Area Outstanding</p>
        <div className="ap-kpi-row">
          <span className="ap-kpi-label">Branch NPL Performance</span>
          <StatBox value={num(nplBranches.length)} label="# of Branch" />
          <span className="ap-chev" aria-hidden="true">›</span>
          {nplBranches.slice(0, 3).map((g) => (
            <div key={g.key} className="ap-npl-card">
              <b>{mio(g.nplOs)} Mio | {pct(g.nplOs, g.os)} | {pct(g.nplOs, condTotal.os)}</b>
              <span>{g.key}</span>
            </div>
          ))}
          {!nplBranches.length && <p className="ap-empty">No NPL in this selection.</p>}
        </div>
        <p className="ap-foot">
          # of Branch = branches with NPL outstanding in this selection (to confirm). Cards = top 3 branches by NPL outstanding.
          % of Area Outstanding = branch NPL outstanding ÷ total outstanding of this selection ({scope}{filterText(fCond, cityOptions)}).
        </p>
      </div>

      <div className="ap-grid ap-grid-3">
        <Card title="KOL Outstanding (in Mio)" sub="By Kolektibilitas">
          <Legend series={[{ name: 'Outstanding', color: PLAFOND }]} extra="Number under each = accounts" />
          <GroupedBars groups={kolGroups} series={[{ name: 'Outstanding', color: PLAFOND }]} width={380} height={250} />
        </Card>
        <Card title="Bucket Breakdown" sub="Number of accounts by Updated DPD">
          <GroupedBars groups={dpdGroups} series={[{ name: 'Accounts', color: PLAFOND }]} width={380} height={250} fmt={countFmt} tip={countTip} showCount={false} />
        </Card>
        <Card title="NPL Breakdown (Outstanding)" sub="NPL = accounts with NPL FLAG = 1 (Kol 3-5); On Time = the rest">
          <NplDonut npl={condTotal.nplOs} total={condTotal.os} />
        </Card>
      </div>

      {/* ---------------- Sales Performance ---------------- */}
      <div className="ap-divider"><span>Sales Performance (Audit Period Only)</span></div>
      <Slicers f={fSales} cityOptions={cityOptions} />
      <p className="ap-summary">
        Opened 1 Sep 2025 to 31 Aug 2026 • {scope}{filterText(fSales, cityOptions)}: <b>{num(salesTotal.accounts)}</b> accounts, plafond <b>Rp {mio(salesTotal.plafond)} Mio</b>,
        outstanding <b>Rp {mio(salesTotal.os)} Mio</b>
      </p>

      <Card title="Referal Performance (in Mio)" sub="By Referal">
        <Legend series={PO_SERIES} extra="Number under each group = accounts" />
        <GroupedBars groups={referal} series={PO_SERIES} />
      </Card>

      <div className="ap-grid ap-grid-3">
        <Card
          title="Top 10 Sales Performance (Outstanding)"
          sub="Sales RCS | Sales Branch RCS, in Mio"
          footnote={M.salesPerAccount ? 'In the source every Sales RCS has exactly one account.' : undefined}
        >
          <HBars rows={topSales} labelWidth={170} />
        </Card>
        <Card
          title="Property Agent Performance (Outstanding)"
          sub={`Referal 99 - Property Agent or Realtor, in Mio${agents.length > PARTNER_MAX ? ` • top ${PARTNER_MAX} of ${agents.length}` : ''}`}
          footnote="Name from Developer/Property Agent Name."
        >
          <HBars rows={agents.slice(0, PARTNER_MAX)} labelWidth={160} />
        </Card>
        <Card
          title="Developer Performance (Outstanding)"
          sub={`Referal 7 - DEVELOPER, in Mio${developers.length > PARTNER_MAX ? ` • top ${PARTNER_MAX} of ${developers.length}` : ''}`}
          footnote="Name from Developer/Property Agent Name."
        >
          <HBars rows={developers.slice(0, PARTNER_MAX)} labelWidth={160} />
        </Card>
      </div>

      <div className="ap-card">
        <div className="ap-kpi-row">
          <span className="ap-kpi-label">Number of Employees</span>
          <span className="ap-chev" aria-hidden="true">›</span>
          <StatBox value="Not in data" label="Total CRM" na />
          <StatBox value="Not in data" label="Total CBM" na />
          <StatBox value="Not in data" label="Total Loan" na />
        </div>
        <p className="ap-foot">The source has no employee or role column, so CRM, CBM and Loan staff cannot be counted.</p>
      </div>

      {/* ---------------- Booking Trend (As of) ---------------- */}
      <div className="ap-divider"><span>Booking Trend (As of)</span></div>
      <Slicers f={fBook} cityOptions={cityOptions} />
      <p className="ap-summary">Active accounts at {ONERM.systemDate} • {scope}{filterText(fBook, cityOptions)}</p>

      <div className="ap-grid ap-grid-wide">
        <Card title="By Product (in Mio)" sub="NPL = number of accounts with NPL FLAG = 1">
          <ProductTable list={bookBase} />
        </Card>
        <Card title={`Total ${scope} vs Selected (Filter)`} sub="Amounts in Rp Mio">
          <TotalVsSelected scope={scope} total={agg(activeInArea)} sel={agg(bookBase)} />
        </Card>
      </div>

      <Card title="Yearly Performance (in Mio)" sub={`By Open_Date year. ${firstYear} is the earliest Open_Date year in the source.`}>
        <Legend series={PO_SERIES} extra="Number under each year = accounts" />
        <GroupedBars groups={yearly} series={PO_SERIES} />
      </Card>

      {/* ---------------- Monthly Booking Trend (Audit Period Only) ---------------- */}
      <div className="ap-divider"><span>Monthly Booking Trend (Audit Period Only)</span></div>
      <Slicers f={fMonth} cityOptions={cityOptions} />
      <p className="ap-summary">
        Opened 1 Sep 2025 to 31 Aug 2026 • {scope}{filterText(fMonth, cityOptions)} (all statuses, paid-off accounts have 0 outstanding)
      </p>

      <Card title="By Product (in Mio)" sub="NPL = number of accounts with NPL FLAG = 1">
        <ProductTable list={monthBase} />
      </Card>

      <Card title="Monthly Performance (in Mio)" sub="By Open_Date month">
        <Legend series={PO_SERIES} extra="Number under each month = accounts" />
        <GroupedBars groups={monthly} series={PO_SERIES} width={1100} />
      </Card>

      <p className="rmer-foot">
        Source: {M.source} (amounts in Rp Mio, rounded). Region and City from {M.mapping} (not in the dataset, assumption to
        confirm). Not in data: the Area names used in the workbook (e.g. "Jatim &amp; Bali Nusra Area VI"), the
        Syariah/Konvensional branch flag, and employee roles (CRM, CBM, Loan).
      </p>
    </section>
  );
}
