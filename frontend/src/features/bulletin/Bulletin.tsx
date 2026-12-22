// One-page A4 bulletins (Mortgage and One RM Analytics) that open as a preview and
// print to PDF with the browser's own print window. No extra npm packages.
// Summary figures only: no customer names or account numbers.
import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import kprData from '../mortgage/data/kprData';
import { ONERM } from '../onerm/data/rmRegionData';
import { ER_BRANCHES, ER_LIST, ER_POTENTIAL, ER_SOURCE } from '../onerm/data/rmErData';
import { rp, pct, num } from '../../lib/format';
import { summaryFigures, rp as rpJt } from '../onerm/Summary';
import type { ErDef, OneRmRegion } from '../onerm/types';

type KprView = (typeof kprData.views)['All regions'];
const KPR_VIEWS: Record<string, KprView> = kprData.views;

const KOL_COLORS = ['#8cbf6b', '#e9b949', '#e58e3a', '#d4642f', '#a8322a'];
const MAX_ROWS = 6;
const signed = (v: number, d = 1) => `${v >= 0 ? '+' : ''}${Number(v).toFixed(d)}%`;
const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/* ---------- Export button ---------- */

export function ExportButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="export-btn" onClick={onClick}>
      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden>
        <path d="M12 3v12m0 0l-5-5m5 5l5-5M5 19h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Export bulletin (PDF)
    </button>
  );
}

/* ---------- Preview overlay + print ---------- */

function BulletinPreview({ fileName, onClose, children, method, flow }: {
  fileName: string; onClose: () => void; children?: ReactNode; method?: ReactNode; flow?: boolean;
}) {
  // Esc closes the preview; while open, the page title becomes the suggested PDF file name.
  useEffect(() => {
    const oldTitle = document.title;
    document.title = fileName;
    document.body.classList.add('bulletin-open');
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.title = oldTitle;
      document.body.classList.remove('bulletin-open');
      window.removeEventListener('keydown', onKey);
    };
  }, [fileName, onClose]);

  return createPortal(
    <div className="bulletin-overlay">
      <div className="bulletin-controls">
        <span className="bulletin-controls-title">Bulletin preview • A4</span>
        <span className="bulletin-controls-hint">In the print window, choose “Save as PDF”.</span>
        <button className="primary-btn bulletin-print" onClick={() => window.print()}>Print / Save as PDF</button>
        <button className="link-btn" onClick={onClose}>Close</button>
      </div>
      <div className={'bulletin-sheet' + (flow ? ' bulletin-sheet-flow' : '')}>{children}</div>
      {method && <div className="bulletin-sheet">{method}</div>}
    </div>,
    document.body,
  );
}

/* ---------- Building blocks ---------- */

function Masthead({ title, scope, position }: { title: ReactNode; scope: ReactNode; position: ReactNode }) {
  return (
    <header className="bl-head">
      <div className="bl-brand">
        <span className="bl-brand-name">CA Platform</span>
        <span className="bl-brand-tag">Consumer Analytics</span>
      </div>
      <div className="bl-title-row">
        <div>
          <h1 className="bl-title">{title}</h1>
          <p className="bl-scope">{scope}</p>
        </div>
        <dl className="bl-meta">
          <div><dt>Position</dt><dd>{position}</dd></div>
          <div><dt>Issued</dt><dd>{today()}</dd></div>
          <div><dt>Audience</dt><dd>Internal audit</dd></div>
        </dl>
      </div>
    </header>
  );
}

function Kpis({ items }: { items: { label: string; value: ReactNode; note?: ReactNode; alert?: boolean }[] }) {
  return (
    <div className="bl-kpis" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map((k) => (
        <div key={k.label} className={'bl-kpi' + (k.alert ? ' is-alert' : '')}>
          <span className="bl-kpi-label">{k.label}</span>
          <span className="bl-kpi-value">{k.value}</span>
          <span className="bl-kpi-note">{k.note}</span>
        </div>
      ))}
    </div>
  );
}

function Block({ title, sub, children, className = '' }: { title: ReactNode; sub?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <section className={'bl-block ' + className}>
      <h2 className="bl-block-title">{title}</h2>
      {sub && <p className="bl-block-sub">{sub}</p>}
      {children}
    </section>
  );
}

interface Finding { text: string; alert?: boolean }

function Findings({ items }: { items: Finding[] }) {
  return (
    <ol className="bl-findings">
      {items.map((f, i) => (
        <li key={i} className={f.alert ? 'is-alert' : ''}>
          <span className="bl-finding-n">{i + 1}</span>
          <span>{f.text}</span>
        </li>
      ))}
    </ol>
  );
}

function Stacked({ segments }: { segments: { label: string; value: number; color: string }[] }) {
  return (
    <>
      <div className="bl-stacked">
        {segments.map((s) => (
          <span key={s.label} style={{ width: `${s.value}%`, background: s.color }} title={`${s.label} ${pct(s.value)}`} />
        ))}
      </div>
      <ul className="bl-legend">
        {segments.map((s) => (
          <li key={s.label}><i style={{ background: s.color }} />{s.label} <b>{pct(s.value)}</b></li>
        ))}
      </ul>
    </>
  );
}

function MiniBars({ items, format }: { items: { label: string; value: number }[]; format: (v: number) => ReactNode }) {
  const max = Math.max(...items.map((x) => x.value)) || 1;
  return (
    <div className="bl-minibars">
      {items.map((x, i) => (
        <div key={x.label} className="bl-minibar">
          <span className="bl-minibar-val">{format(x.value)}</span>
          <span className="bl-minibar-track">
            <span style={{ height: `${(x.value / max) * 100}%` }} className={i === items.length - 1 ? 'is-last' : ''} />
          </span>
          <span className="bl-minibar-label">{x.label}</span>
        </div>
      ))}
    </div>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
interface BlColumn<T> {
  key: string; label: ReactNode; align?: 'left';
  format?: (v: any, r: T & Record<string, any>) => ReactNode;
  flag?: (v: any, r: T & Record<string, any>) => string | null;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

function Table<T extends { name: string }>({ columns, rows, highlight, className = '' }: {
  columns: BlColumn<T>[]; rows: T[]; highlight?: (r: T) => boolean; className?: string;
}) {
  return (
    <table className={`bl-table ${className}`}>
      <thead>
        <tr>{columns.map((c, i) => <th key={i} className={c.align === 'left' ? 'left' : ''}>{c.label}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.name} className={highlight && highlight(r) ? 'is-hl' : ''}>
            {columns.map((c, i) => {
              const cell = (r as T & Record<string, any>)[c.key]; // eslint-disable-line @typescript-eslint/no-explicit-any
              const flag = c.flag && c.flag(cell, r);
              return (
                <td key={i} className={(c.align === 'left' ? 'left ' : '') + (flag ? 'flag-' + flag : '')}>
                  {c.format ? c.format(cell, r) : cell}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Footer({ lines, page = 1, of = 2 }: { lines: string[]; page?: number; of?: number }) {
  return (
    <footer className="bl-foot">
      <span>{lines.join(' • ')}</span>
      <span>Page {page} of {of}</span>
    </footer>
  );
}

/* ---------- Page 2: how the figures are calculated ---------- */

// groups: [{ heading, rows: [[figure, how it is calculated, data used]] }]
interface Method {
  title: string; scope: string; position: string; intro: string;
  groups: { heading: string; rows: string[][] }[]; notes: string[]; footerLines: string[];
}

function MethodPage({ title, scope, position, intro, groups, notes, footerLines }: Method) {
  return (
    <>
      <header className="bl-head bl-head-small">
        <div className="bl-brand">
          <span className="bl-brand-name">CA Platform</span>
          <span className="bl-brand-tag">{title} • {scope} • Position {position}</span>
        </div>
        <h1 className="bl-title bl-title-small">How the figures are calculated</h1>
        <p className="bl-scope">{intro}</p>
      </header>

      <table className="bl-method">
        <colgroup><col style={{ width: '24%' }} /><col style={{ width: '50%' }} /><col style={{ width: '26%' }} /></colgroup>
        <thead><tr><th>Figure</th><th>How it is calculated</th><th>Data used</th></tr></thead>
        {groups.map((g) => (
          <tbody key={g.heading}>
            <tr className="bl-method-group"><td colSpan={3}>{g.heading}</td></tr>
            {g.rows.map(([fig, how, cols]) => (
              <tr key={fig}><td className="bl-method-fig">{fig}</td><td>{how}</td><td className="bl-method-cols">{cols}</td></tr>
            ))}
          </tbody>
        ))}
      </table>

      <Block title="Flags, thresholds and units used in this bulletin">
        <ul className="bl-notes">{notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </Block>

      <Footer lines={footerLines} page={2} />
    </>
  );
}

// Page 2 of the mortgage bulletin. Definitions follow scripts/build_kpr_data.py: change both together.
function mortgageMethod(v: KprView, scope: string): Method {
  const unit = v.unitLabel;
  const unitRule = ({
    Region: 'Each of the 6 CA Platform regions. Region comes from the Area column (Area Jakarta, Tangerang, Bekasi → Jakarta, etc.); every account at a Syariah branch counts under Syariah only.',
    Area: `Each area inside ${scope}, from the Area column ("Area " removed from the name).`,
    Branch: `Each branch inside ${scope}, from the Branch_Name column.`,
  } as Record<string, string>)[unit];
  return {
    title: 'Mortgage Bulletin',
    scope,
    position: kprData.asOf,
    intro: `All figures are calculated from ${kprData.source} at the position date. Unless stated otherwise, they use open accounts only: Status is Active or Restructured (Closed accounts are left out).`,
    groups: [
      {
        heading: 'Headline numbers',
        rows: [
          ['Outstanding', 'Sum of the current balance of all open accounts.', 'Balance_Equivalent_IDR'],
          ['Plafond', 'Sum of the original facility amount of all open accounts.', 'Original_Balance_Equivalent_IDR/ Plafon'],
          ['Number of debtors', 'Count of unique customer numbers. Open accounts = count of rows.', 'Customer_CIF'],
          ['NPL gross', 'Outstanding of accounts flagged NPL, divided by total outstanding.', 'NPL Flag = Y'],
          ['DPD 30+', 'Outstanding of accounts more than 30 days past due, divided by total outstanding.', 'Days_Past_Due > 30'],
          ['OS in arrears (DPD 1+)', 'Outstanding of accounts at least 1 day past due; % = that amount ÷ total outstanding.', 'Days_Past_Due ≥ 1'],
          ['Booking YTD and YoY', 'Plafond of accounts opened from 1 Jan to the position date, closed accounts included. YoY compares it with 1 Jan to the same date one year earlier: (this year − last year) ÷ last year.', 'Open_Date, Plafon'],
        ],
      },
      {
        heading: 'Charts and tables',
        rows: [
          ['Collectibility distribution', 'Outstanding in each collectibility grade (Kol 1 to 5) ÷ total outstanding.', 'Kolektibilitas'],
          ['New bookings last 12 months', 'Plafond of accounts opened in each of the last 12 full months, closed accounts included. The last bar is the latest full month.', 'Open_Date, Plafon'],
          [`${unit} watchlist`, `${unitRule} NPL, DPD 30+ and Kol 2 are calculated as above, but within the ${unit.toLowerCase()}. Accounts = count of open accounts.`, 'Area, Branch_Name, Branch (Syariah/Konvensional)'],
          ...(v.worstLabel !== unit
            ? [[`${v.worstLabel} with highest NPL`, `Inside each ${unit.toLowerCase()}, the ${v.worstLabel.toLowerCase()} with the highest NPL % (NPL outstanding ÷ outstanding of that ${v.worstLabel.toLowerCase()}).`, v.worstLabel === 'Area' ? 'Area' : 'Branch_Name']]
            : []),
          ['Product', 'Outstanding, share of total outstanding and NPL % per product. Interest rate = average rate weighted by outstanding.', 'Product_Description, Interest Rate'],
          ['Channel', 'Share of total outstanding and NPL % per referral channel.', 'Referal'],
        ],
      },
      {
        heading: 'Key findings',
        rows: [
          ['Highest NPL', `The ${unit.toLowerCase()} with the highest NPL %, compared with the NPL of ${scope === 'All regions' ? 'the whole portfolio' : scope}. Also counts how many ${unit.toLowerCase()}s are more than 15% above that NPL.`, 'as above'],
          ['Re-default', 'Restructured accounts now at least 1 day past due, divided by all restructured accounts (count of accounts, not outstanding).', 'Status = Restructured, Days_Past_Due'],
          ['Early arrears, new bookings', 'Accounts opened this year (YTD) that are now at least 1 day past due, divided by all YTD bookings (count of accounts).', 'Open_Date, Days_Past_Due'],
          ['Price exception', 'YTD bookings whose interest rate is below the rate from the pricing grid, divided by all YTD bookings (count of accounts).', 'Interest Rate, Interest Rate from Pricing'],
          ['Property', 'Share of outstanding and NPL % for primary and secondary property. LTV = average LTV weighted by outstanding.', 'Primary/Secondary, LTV'],
        ],
      },
    ],
    notes: [
      'Red row or red NPL: more than 15% above the average NPL (NPL ≥ 1.15 × average). Green NPL: at least 10% below it (≤ 0.9 × average).',
      `Red marker on a finding: highest NPL more than 15% above average; DPD 30+ of 5% or more; re-default of 10% or more; early arrears of 5% or more; or secondary property NPL more than 15% above primary.`,
      `Long lists show the top ${MAX_ROWS} rows by NPL; the subtitle says how many there are in total.`,
      'Money: Rp B = billion, Rp T = trillion (1 T = 1,000 B), rounded to one or two decimals. Percentages are rounded, so parts may not add up to exactly 100%.',
      'These thresholds are set for this dashboard mock-up. They are not bank policy and should be confirmed before the bulletin is used.',
    ],
    footerLines: [`Source: ${kprData.source}`, 'Dummy data, summary figures only'],
  };
}

/* ================= Mortgage bulletin ================= */

export function MortgageBulletin({ kprRegion, onClose }: { kprRegion: string; onClose: () => void }) {
  const v = KPR_VIEWS[kprRegion] ?? KPR_VIEWS['All regions'];
  const a = v.audit;
  const c = v.collection;
  const s = a.summary;
  const unit = v.unitLabel;
  const scope = kprRegion === 'All regions' ? 'All regions' : kprRegion;

  const units = [...a.units].sort((x, y) => y.npl - x.npl);
  const top = units[0];
  const channels = [...a.channels].sort((x, y) => y.npl - x.npl);
  const aboveAvg = units.filter((u) => u.npl >= s.npl * 1.15);

  const findings: Finding[] = [
    {
      alert: top.npl >= s.npl * 1.15,
      text: `Highest NPL ${unit.toLowerCase()}: ${top.name} at ${pct(top.npl, 2)}, against ${pct(s.npl, 2)} for ${scope.toLowerCase() === 'all regions' ? 'the whole portfolio' : scope}. ${aboveAvg.length} of ${units.length} ${unit.toLowerCase()}s are more than 15% above the average.`,
    },
    {
      alert: c.summary.dpd30 >= 5,
      text: `${num(c.summary.arrearsAccounts)} accounts are in arrears (DPD 1+), ${rp(c.summary.arrearsB)} or ${pct(c.summary.arrearsShare)} of outstanding. DPD 30+ stands at ${pct(c.summary.dpd30)}.`,
    },
    {
      alert: c.restructuring.redefault >= 10,
      text: `Re-default: ${pct(c.restructuring.redefault)} of ${num(c.restructuring.accounts)} restructured accounts (${rp(c.restructuring.osB)}) are back in arrears.`,
    },
    {
      alert: a.sales.earlyArrears >= 5,
      text: `Early arrears on new bookings: ${pct(a.sales.earlyArrears)} of YTD bookings are already DPD 1+. Price exception: ${pct(a.sales.exception)} of YTD bookings priced under the grid.`,
    },
    (() => {
      const [p1, p2] = a.property;
      return {
        alert: p2 && p2.npl >= p1.npl * 1.15,
        text: `Property: ${p1.name} ${pct(p1.share, 0)} of outstanding (NPL ${pct(p1.npl, 2)}, LTV ${pct(p1.ltv, 0)}), ${p2.name} ${pct(p2.share, 0)} (NPL ${pct(p2.npl, 2)}, LTV ${pct(p2.ltv, 0)}).`,
      };
    })(),
  ];

  return (
    <BulletinPreview fileName={`Mortgage bulletin - ${scope} - ${kprData.asOf}`} onClose={onClose} method={<MethodPage {...mortgageMethod(v, scope)} />}>
      <Masthead title="Mortgage Bulletin" scope={`KPR audit and collection summary • ${scope}`} position={kprData.asOf} />

      <Kpis
        items={[
          { label: 'Outstanding', value: rp(s.osB), note: `Plafond ${rp(s.plafonB)}` },
          { label: 'Number of debtors', value: num(s.debtors), note: `${num(s.accounts)} open accounts` },
          { label: 'NPL gross', value: pct(s.npl, 2), note: 'Kol 3-5, % of outstanding', alert: true },
          { label: 'DPD 30+', value: pct(c.summary.dpd30), note: '% of outstanding', alert: true },
          { label: 'OS in arrears (DPD 1+)', value: rp(c.summary.arrearsB), note: `${pct(c.summary.arrearsShare)} of portfolio` },
          { label: 'Booking YTD', value: rp(a.sales.ytdB), note: `${a.sales.ytdYoy == null ? 'New' : signed(a.sales.ytdYoy)} YoY` },
        ]}
      />

      <div className="bl-grid">
        <Block title="Key findings" sub="Points for audit attention, calculated from this position">
          <Findings items={findings} />
        </Block>
        <div className="bl-stack">
          <Block title="Collectibility distribution" sub="% of outstanding">
            <Stacked segments={a.kol.map((k, i) => ({ label: k.label, value: k.value, color: KOL_COLORS[i] }))} />
          </Block>
          <Block title="New bookings last 12 months" sub="Plafond booked per month, Rp B">
            <MiniBars items={a.sales.monthly.map((m) => ({ label: m.label.split(' ')[0], value: m.valueB }))} format={(x) => x.toFixed(0)} />
          </Block>
        </div>
      </div>

      <Block
        title={`${unit} watchlist`}
        sub={`Sorted by NPL${units.length > MAX_ROWS ? `, top ${MAX_ROWS} of ${units.length} ${unit.toLowerCase()}${unit === 'Branch' ? 'es' : 's'}` : ''}. Red: more than 15% above the average NPL of ${pct(s.npl, 2)}`}
      >
        <Table
          rows={units.slice(0, MAX_ROWS)}
          highlight={(r) => r.npl >= s.npl * 1.15}
          columns={[
            { key: 'name', label: unit, align: 'left' },
            { key: 'osB', label: 'Outstanding', format: rp },
            { key: 'accounts', label: 'Accounts', format: num },
            { key: 'npl', label: 'NPL', format: (x) => pct(x, 2), flag: (x) => (x >= s.npl * 1.15 ? 'bad' : x <= s.npl * 0.9 ? 'good' : null) },
            { key: 'dpd30', label: 'DPD 30+', format: (x) => pct(x) },
            { key: 'kol2', label: 'Kol 2', format: (x) => pct(x) },
            // Only when the drill-down level differs from the row level (e.g. Region -> Area)
            ...(v.worstLabel !== unit
              ? [{ key: 'worstName', label: `${v.worstLabel} with highest NPL`, align: 'left' as const, format: (x: string, r: { worstValue: number }) => `${x} (${pct(r.worstValue, 2)})` }]
              : []),
          ]}
        />
      </Block>

      <div className="bl-grid bl-grid-even">
        <Block title="Product" sub="Red: NPL more than 15% above the average">
          <Table
            rows={a.products}
            columns={[
              { key: 'name', label: 'Product', align: 'left' },
              { key: 'osB', label: 'Outstanding', format: rp },
              { key: 'share', label: 'Share', format: (x) => pct(x, 0) },
              { key: 'npl', label: 'NPL', format: (x) => pct(x, 2), flag: (x) => (x >= s.npl * 1.15 ? 'bad' : null) },
              { key: 'rate', label: 'Interest rate', format: (x) => pct(x, 2) },
            ]}
          />
        </Block>
        <Block title="Channel" sub="Share of outstanding and NPL, sorted by NPL">
          <Table
            rows={channels}
            columns={[
              { key: 'name', label: 'Channel', align: 'left' },
              { key: 'share', label: 'Share', format: (x) => pct(x, 0) },
              { key: 'npl', label: 'NPL', format: (x) => pct(x, 2), flag: (x) => (x >= s.npl * 1.15 ? 'bad' : x <= s.npl * 0.9 ? 'good' : null) },
            ]}
          />
        </Block>
      </div>

<Footer lines={[`Source: ${kprData.source}`, 'Open accounts only (active + restructured)', 'Dummy data, summary figures only']} />
    </BulletinPreview>
  );
}

// ---------- One RM: everything below is read from the One RM dataset (rmRegionData.ts, rmErData.ts) ----------

const rpB = (b: number) => (b >= 1000 ? `Rp ${(b / 1000).toFixed(2)} T` : `Rp ${b.toFixed(1)} B`);

// Potential issues for one ER in a scope; null when the source has no result for that ER
function erScopeCount(er: ErDef, branches: string[]) {
  if (er.status !== 'result') return null;
  return branches.reduce((s, b) => s + (ER_POTENTIAL[b] ? ER_POTENTIAL[b][er.id] || 0 : 0), 0);
}

// Page 2 of the One RM bulletin
function rmMethod(scope: string): Method {
  return {
    title: 'One RM Analytics Bulletin',
    scope,
    position: ONERM.systemDate,
    intro: `Every figure is calculated from ${ONERM.source} (sheet "${ONERM.sheet}", ${num(ONERM.rows)} rows) by backend/scripts/build_onerm_data.py. Nothing is typed in. Where the dataset has no figure, the bulletin says "Not in data".`,
    groups: [
      {
        heading: 'Headline numbers',
        rows: [
          ['Active accounts', 'Count of rows with Status = 1 (Active, per the Data Dictionary). Paid-off accounts (Status = 2) are left out.', 'Status'],
          ['Plafond', 'Sum of the original facility amount of active accounts.', 'Original_Balance_Equivalent_IDR'],
          ['Outstanding', 'Sum of the current balance of active accounts.', 'Balance_Equivalent_IDR'],
          ['Potential issues', `Accounts (any status) where at least one ER result column is filled and is not "PASS". Only ${ONERM.erWithResults.length} of 10 ERs have results in the source.`, 'ER result columns'],
          ['Position', 'The System_Date in the source.', 'System_Date'],
        ],
      },
      {
        heading: 'Tables',
        rows: [
          ['ER results in the source', 'For each ER, the result column it is read from and the values found. A potential issue is a filled value other than PASS. "Empty" = the column is NULL in every row. "No column" = the dataset has no result for this ER.', 'Pricing Analytics, Minimum Booking Age, ...'],
          ['Region overview', 'Branches, active accounts, plafond, outstanding and potential issues per region. All areas = the sum of all rows.', 'as above'],
          ['Region and city', `Not in the dataset. Each Branch_Code is linked to a city and region by ${ONERM.mapping}, which is an assumption to be confirmed (see its Read_Me sheet).`, 'Branch_Code + mapping'],
        ],
      },
      {
        heading: 'Not in the source',
        rows: ONERM.notInSource.map((n) => [n.label, `Not shown: the dataset has no ${n.needs}.`, '—']),
      },
    ],
    notes: [
      'Key findings are fixed sentences filled with the Summary tab figures. Red marker: NPL, Kol 2, flagged accounts, ERs without result or unverified ERs above 0.',
      'Money: Rp B = billion, Rp T = trillion (1 T = 1,000 B), rounded.',
      'DUMMY DATA: the source file is a prototype dataset. In the secure system the same script reads the SQL tables.',
    ],
    footerLines: [`Source: ${ONERM.source} + ${ONERM.mapping}`, 'Summary figures only'],
  };
}

/* ================= One RM Analytics bulletin ================= */

// Key findings: fixed sentences, only the {figures} change (filled from summaryFigures, as on the Summary tab).
// alert: the condition in RmBulletin that puts a red marker on the finding.
type FindingAlert = 'npl' | 'kol2' | 'flagged' | 'noResult' | 'unverified';
export const RM_FINDINGS: { alert?: FindingAlert; text: string }[] = [
  { text: '{accounts} active accounts in {branches} branches, with {outstanding} outstanding and {plafond} plafond.' },
  { alert: 'npl', text: 'NPL ratio is {nplRatio} of outstanding: {nplOutstanding} in {nplAccounts} accounts (Kol 3-5).' },
  { alert: 'kol2', text: '{kol2Accounts} accounts with {kol2Outstanding} outstanding are in Kol 2 (special mention).' },
  { text: '{booked} accounts were booked in the audit period, with {bookedPlafond} plafond.' },
  { alert: 'flagged', text: '{flagged} accounts are flagged by at least one ER, with {erHits} ER hits in total.' },
  { alert: 'noResult', text: '{ersWithPotential} of {ers} ERs have potential issues; {noResult} ERs have no result in the source.' },
  { alert: 'unverified', text: '{verified} of {ersWithPotential} ERs with potential issues are verified, with {actual} actual issues entered.' },
];

export function RmBulletin({ area, onClose }: { area: string; onClose: () => void }) {
  const wholeBank = area === 'All areas';
  const scope = wholeBank ? 'All areas' : area;
  const regions = ONERM.regions;
  const total: OneRmRegion = {
    name: 'All areas',
    branches: regions.reduce((s, r) => s + r.branches, 0),
    accounts: regions.reduce((s, r) => s + r.accounts, 0),
    plafondB: regions.reduce((s, r) => s + r.plafondB, 0),
    outstandingB: regions.reduce((s, r) => s + r.outstandingB, 0),
    issues: regions.reduce((s, r) => s + (r.issues || 0), 0),
  };
  const sel = wholeBank ? total : regions.find((r) => r.name === area) ?? total;
  const selIssues = sel.issues ?? 0;
  const branches = wholeBank ? Object.values(ER_BRANCHES).flat() : ER_BRANCHES[area] || [];
  const erRows = ER_LIST.map((e) => ({ ...e, name: e.id, count: erScopeCount(e, branches) }));
  // Figures for the key findings, as on the Summary tab (numbers only: they fill the RM_FINDINGS placeholders)
  const s = summaryFigures(area);
  const fig: Record<string, string> = {
    accounts: num(sel.accounts), branches: num(sel.branches), outstanding: rpB(sel.outstandingB), plafond: rpB(sel.plafondB),
    nplRatio: s.os ? pct((s.nplOs / s.os) * 100, 1) : '0.0%', nplOutstanding: rpJt(s.nplOs), nplAccounts: num(s.npl.length),
    kol2Accounts: num(s.kol2.length), kol2Outstanding: rpJt(s.kol2Os),
    booked: num(s.booked.length), bookedPlafond: rpJt(s.bookedPlafond),
    flagged: num(s.flagged.length), erHits: num(s.hits),
    ers: num(s.ers.length), ersWithPotential: num(s.withPotential.length), noResult: num(s.noResult.length),
    verified: num(s.verified), actual: num(s.confirmed),
  };
  const alertWhen: Record<FindingAlert, boolean> = {
    npl: s.npl.length > 0, kol2: s.kol2.length > 0, flagged: s.flagged.length > 0,
    noResult: s.noResult.length > 0, unverified: s.verified < s.withPotential.length,
  };
  const findings: Finding[] = RM_FINDINGS.map((f) => ({ alert: f.alert ? alertWhen[f.alert] : false, text: f.text.replace(/\{(\w+)\}/g, (_, k: string) => fig[k]) }));

  return (
    <BulletinPreview fileName={`One RM Analytics bulletin - ${scope} - ${ONERM.systemDate}`} onClose={onClose} method={<MethodPage {...rmMethod(scope)} />}>
      <Masthead title="One RM Analytics Bulletin" scope={`Mortgage portfolio and ER results • ${scope}`} position={ONERM.systemDate} />

      <Kpis
        items={[
          { label: 'Active accounts', value: num(sel.accounts), note: `${num(sel.branches)} branches` },
          { label: 'Plafond', value: rpB(sel.plafondB), note: 'Active accounts' },
          { label: 'Outstanding', value: rpB(sel.outstandingB), note: 'Active accounts' },
          { label: 'Potential issues', value: num(selIssues), note: `${ONERM.erWithResults.length} of 10 ERs have results`, alert: selIssues > 0 },
        ]}
      />

      <div className="bl-grid">
        <Block title="Key findings" sub="Fixed sentences; only the figures change. Figures as on the Summary tab">
          <Findings items={findings} />
        </Block>
        <Block title="ER results in the source" sub="Potential issues in this scope, per ER">
          <Table
            rows={erRows}
            columns={[
              { key: 'name', label: 'ER', align: 'left' },
              { key: 'column', label: 'Source column', align: 'left', format: (x) => x || '—' },
              { key: 'count', label: 'Potential', format: (x) => (x == null ? 'No result' : num(x)), flag: (x) => (x == null ? 'warn' : x > 0 ? 'bad' : null) },
            ]}
          />
        </Block>
      </div>

      <Block title="Region overview" sub={`Active accounts. Region from ${ONERM.mapping}${wholeBank ? '' : `. Highlighted: ${area}`}`}>
        <Table
          rows={[...regions, total]}
          highlight={(r) => r.name === area}
          columns={[
            { key: 'name', label: 'Region', align: 'left' },
            { key: 'branches', label: 'Branches', format: num },
            { key: 'accounts', label: 'Active accounts', format: num },
            { key: 'plafondB', label: 'Plafond', format: rpB },
            { key: 'outstandingB', label: 'Outstanding', format: rpB },
            { key: 'issues', label: 'Potential issues', format: (x) => (x == null ? 'No result' : num(x)) },
          ]}
        />
      </Block>

      <Block title="Not in the source" sub="Figures the One RM dashboard cannot show until the dataset has them">
        <ul className="bl-notes">
          {ONERM.notInSource.map((n) => <li key={n.label}><b>{n.label}</b>: needs {n.needs}</li>)}
        </ul>
      </Block>

      <Footer lines={[`Source: ${ONERM.source} + ${ONERM.mapping}`, 'Summary figures only, no customer-level information']} />
    </BulletinPreview>
  );
}

/* ---------- One RM Analytics Testing: PDF export of every flagged account ---------- */

// summary: the ER tab's card flow (Total ER › No Potential / Potential › Actual Issue), as on screen
// rows: the ER breakdown table as on screen [{ id, description, potential (null = no result), actual, entered, status }]
// flagged: one row per account per ER that flags it, in the area / branch shown on screen
//   [{ erId, erDesc, region, branch, account, customer, product, kol, osJt, openDate }]
export interface ErReportRow { id: string; description: string; potential: number | null; actual: number; entered: boolean; status: string }
export interface ErReportFlagged {
  erId: string; erDesc: string; region: string; branch: string; account: string; customer: string; product: string;
  kol: number; osJt: number; openDate: string;
}

export function ErReport({ summary, rows, flagged, scope, product, period, onClose }: {
  summary: { label: string; value: ReactNode; note?: string; alert?: boolean }[];
  rows: ErReportRow[]; flagged: ErReportFlagged[]; scope: string; product: string; period: string; onClose: () => void;
}) {
  const title = 'ER Testing Report';
  const numbered = <R,>(list: R[], key: (r: R) => string) => list.map((r, i) => ({ ...r, name: key(r), n: i + 1 }));
  const accounts = new Set(flagged.map((f) => f.account)).size;
  const multiRegion = new Set(flagged.map((f) => f.region)).size > 1; // region under the branch only when it varies
  return (
    <BulletinPreview fileName={`${title} - ${product} - ${scope} - ${today()}`} onClose={onClose} flow>
      <Masthead title={title} scope={`One RM Analytics Testing • ${product} • ${scope}`} position={period} />
      <Kpis items={summary.map((k) => ({ ...k, note: k.note || '' }))} />
      <Block title="ER breakdown" sub="Potential Issue from the source; Actual Issue and Status entered by the auditor">
        <Table
          rows={numbered(rows, (r) => r.id)}
          columns={[
            { key: 'n', label: 'No' },
            { key: 'id', label: 'ER', align: 'left' },
            { key: 'description', label: 'ER Description', align: 'left' },
            { key: 'potential', label: 'Potential Issue', format: (x) => (x == null ? 'No result' : num(x)), flag: (x) => (x == null ? 'warn' : x > 0 ? 'bad' : null) },
            { key: 'actual', label: 'Actual Issue', format: (x, r) => (r.entered ? num(x) : 'Not entered') },
            { key: 'status', label: 'Status', align: 'left' },
          ]}
        />
      </Block>
      <Block
        title={`Flagged accounts (${num(flagged.length)} items, ${num(accounts)} accounts)`}
        sub="Every account with a potential issue; an account flagged by several ERs appears once per ER. Outstanding in Rp Jt."
      >
        {flagged.length ? (
          <Table
            className="bl-table-dense"
            rows={numbered(flagged, (f) => `${f.erId}|${f.account}`)}
            columns={[
              { key: 'n', label: 'No' },
              { key: 'erDesc', label: 'ER flagged on', align: 'left', format: (x, r) => <><b>{r.erId}</b> {x}</> },
              { key: 'branch', label: multiRegion ? 'Branch / Region' : 'Branch', align: 'left', format: (x, r) => (multiRegion ? <>{x}<span className="bl-rule">{r.region}</span></> : x) },
              { key: 'account', label: 'Account No', align: 'left' },
              { key: 'customer', label: 'Customer', align: 'left' },
              { key: 'product', label: 'Product', align: 'left' },
              { key: 'kol', label: 'Kol', flag: (x) => (x >= 3 ? 'bad' : null) },
              { key: 'osJt', label: 'Outstanding', format: (x) => num(Math.round(x)) },
              { key: 'openDate', label: 'Open date' },
            ]}
          />
        ) : <p>No account has a potential issue in this scope.</p>}
      </Block>
      <p className="bl-flow-foot">
        Source: {ER_SOURCE.source} (dummy data) • Actual Issue and Status entered in this browser • Region grouping: {ER_SOURCE.mapping} (assumption)
      </p>
    </BulletinPreview>
  );
}