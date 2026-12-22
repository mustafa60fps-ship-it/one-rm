// One RM Analytics: "Summary" tab = what the Auditee Profile and ER Testing tabs say, in one place:
// one band per tab (headline figures, one chart, one list).
// Same data and rules as those tabs (accounts.ts, data/rmErData.ts); Actual Issue entries are read from this
// browser's storage, where the ER Testing tab saves them.
import type { ReactNode } from 'react';
import { COLORS } from '../../components/ui';
import { ACCOUNTS, BRANCH_TYPES, type Account } from './accounts';
import { SAMPLE_META as M } from './data/rmSampleData';
import { ER_AUDIT_PERIOD, ER_BRANCHES, ER_LIST } from './data/rmErData';
import { ONERM } from './data/rmRegionData';
import { loadActuals, erTotals, type Actuals } from './ErBreakdown';

type SummaryTab = 'profile' | 'er';
const TAB_NAMES: Record<SummaryTab, string> = { profile: 'Auditee Profile', er: 'One RM Analytics Testing' };

const num = (n: number) => n.toLocaleString('en-US');
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : '–');
export const rp = (jt: number) => (jt >= 1e6 ? `Rp ${(jt / 1e6).toFixed(2)} T` : jt >= 1000 ? `Rp ${(jt / 1000).toFixed(1)} B` : `Rp ${Math.round(jt)} Mio`);
const sumOs = (list: Account[]) => list.reduce((s, a) => s + a.osJt, 0);
const inPeriod = (a: Account) => a.openDate >= M.auditFrom && a.openDate <= M.auditTo;

// Total per key, largest first
function topBy(list: Account[], key: keyof Account, value: (a: Account) => number, n = 3): [string, number][] {
  const m = new Map<string, number>();
  list.forEach((a) => m.set(String(a[key]), (m.get(String(a[key])) || 0) + value(a)));
  return [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, n);
}

function Stat({ value, label, note, alert }: { value: ReactNode; label: string; note?: string; alert?: boolean }) {
  return (
    <div className="sum-stat">
      <b className={alert ? 'is-red' : ''}>{value}</b>
      <span>{label}</span>
      {note && <em>{note}</em>}
    </div>
  );
}

// Name and figure on one line, a thin bar under them: long ER names wrap instead of being cut
interface BarRow { label: string; value: number; color: string; tip?: string; display?: string }

function BarList({ rows }: { rows: BarRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="sum-bars">
      {rows.map((r) => (
        <li key={r.label} title={r.tip || `${r.label}: ${num(r.value)}`}>
          <span>{r.label}</span>
          <b>{r.display ?? num(r.value)}</b>
          <i><span style={{ width: `${(r.value / max) * 100}%`, background: COLORS[r.color] }} /></i>
        </li>
      ))}
    </ul>
  );
}

function TopList({ rows }: { rows: [string, string][] }) {
  return rows.length ? (
    <ul className="sum-list">
      {rows.map(([k, v]) => <li key={k}><span>{k || 'Empty in source'}</span><b>{v}</b></li>)}
    </ul>
  ) : <p className="sum-empty">None in this area.</p>;
}

const Col = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="sum-col">
    <p className="sum-list-title">{title}</p>
    {children}
  </div>
);

function Band({ tab, sub, openTab, children }: { tab: SummaryTab; sub: string; openTab: (tab: SummaryTab) => void; children?: ReactNode }) {
  return (
    <section className="panel sum-band">
      <div className="sum-band-head">
        <div>
          <h3>{TAB_NAMES[tab]}</h3>
          <p className="panel-sub">{sub}</p>
        </div>
        <button className="link-btn" onClick={() => openTab(tab)}>Open {TAB_NAMES[tab]} ›</button>
      </div>
      <div className="sum-band-body">{children}</div>
    </section>
  );
}

// The Summary tab's figures for an area; the One RM bulletin's key findings use the same ones.
// actuals: Actual Issue entries, read fresh by default because the ER tab saves them as the auditor works.
export function summaryFigures(region: string, actuals: Actuals = loadActuals()) {
  const wholeBank = region === 'All areas';
  const inArea = ACCOUNTS.filter((a) => wholeBank || a.region === region);

  /* Auditee Profile: active accounts (As of) + bookings in the audit period */
  const active = inArea.filter((a) => a.status === 'Aktif');
  const npl = active.filter((a) => a.npl);
  const kol2 = active.filter((a) => a.kol === 2);
  const kol2Plus = active.filter((a) => a.kol >= 2); // Kol 2-5
  const booked = inArea.filter(inPeriod);

  /* ER Testing: all products, area level (same rule as the ER tab's "all branches" view) */
  const erBranches = wholeBank ? Object.values(ER_BRANCHES).flat() : ER_BRANCHES[region] || [];
  const ers = erBranches.length
    ? ER_LIST.map((er) => {
      const t = erTotals(er, erBranches, actuals);
      const entry = actuals[`@${region}|${er.id}`];
      return { er, ...t, actual: entry ? entry.value : t.actual, checkedPot: entry ? t.potential : t.checkedPotential, done: Boolean(entry) || (t.checked > 0 && t.pending === 0) };
    })
    : [];
  const withPotential = ers.filter((r) => (r.potential ?? 0) > 0).sort((x, y) => (y.potential ?? 0) - (x.potential ?? 0));

  return {
    inArea, active, npl, kol2, kol2Plus, booked, ers, withPotential,
    os: sumOs(active),
    plafond: active.reduce((s, a) => s + a.plafondJt, 0),
    nplOs: sumOs(npl),
    kol2Os: sumOs(kol2),
    kol2PlusOs: sumOs(kol2Plus),
    bookedPlafond: booked.reduce((s, a) => s + a.plafondJt, 0),
    noResult: ers.filter((r) => r.noResult),
    hits: withPotential.reduce((s, r) => s + (r.potential ?? 0), 0),
    confirmed: ers.reduce((s, r) => s + r.actual, 0),
    checkedPot: ers.reduce((s, r) => s + (r.checkedPot || 0), 0),
    verified: withPotential.filter((r) => r.done).length,
    flagged: inArea.filter((a) => a.ers), // any status, same as "Potential issues" in the KPI row
  };
}

export function RmSummary({ region, openTab }: { region: string; openTab: (tab: SummaryTab) => void }) {
  const {
    active, os, plafond, npl, nplOs, kol2, kol2Os, kol2Plus, kol2PlusOs, booked, bookedPlafond,
    ers, withPotential, noResult, hits, confirmed, checkedPot, verified, flagged,
  } = summaryFigures(region);
  const [topProduct] = topBy(active, 'product', (a) => a.plafondJt, 1);
  const nplBranches = topBy(npl, 'branch', (a) => a.osJt);
  const kolRows = [1, 2, 3, 4, 5].map((k) => {
    const list = active.filter((a) => a.kol === k);
    return { label: `Kol ${k}`, value: list.length, color: k === 1 ? 'green' : k === 2 ? 'orange' : 'red', tip: `Kol ${k}: ${num(list.length)} accounts • ${rp(sumOs(list))}` };
  });
  const byType = BRANCH_TYPES.map((t): [string, Account[]] => [t, active.filter((a) => a.branchType === t)])
    .filter(([, list]) => list.length)
    .map(([t, list]): [string, string] => [t, `${rp(sumOs(list))} • NPL ${pct(sumOs(list.filter((a) => a.npl)), sumOs(list))}`]); // same basis as the NPL ratio

  const erRows = withPotential.map((r) => ({
    label: `${r.er.id} ${r.er.description}`,
    value: r.potential ?? 0,
    color: 'red',
    display: r.done ? `${num(r.potential ?? 0)} • ${num(r.actual)} actual` : num(r.potential ?? 0),
  }));

  return (
    <>
      <Band tab="profile" sub={`Credit quality and mix of active accounts at ${ONERM.systemDate} • bookings in the audit period`} openTab={openTab}>
        <div className="sum-stats">
          <Stat value={pct(nplOs, os)} label="NPL ratio" note={`${rp(nplOs)} • ${num(npl.length)} accounts`} alert={nplOs > 0} />
          <Stat value={num(kol2Plus.length)} label="Kol 2 and above accounts" note={`${rp(kol2PlusOs)} • of which Kol 2 (special mention): ${num(kol2.length)} accounts, ${rp(kol2Os)}`} alert={kol2Plus.length > 0} />
          <Stat value={num(booked.length)} label="Booked in audit period" note={`${rp(bookedPlafond)} plafond`} />
          <Stat value={topProduct ? pct(topProduct[1], plafond) : '–'} label="Top product share" note={topProduct ? topProduct[0] : 'No accounts'} />
        </div>
        <Col title="Kolektibilitas • accounts"><BarList rows={kolRows} /></Col>
        <Col title="Outstanding by branch type">
          <TopList rows={byType} />
          <p className="sum-list-title">Top branches by NPL outstanding</p>
          <TopList rows={nplBranches.map(([b, v]) => [b, rp(v)])} />
        </Col>
      </Band>

      <Band tab="er" sub={`Exception reports, all products • ${ER_AUDIT_PERIOD}`} openTab={openTab}>
        {ers.length ? (
          <>
            <div className="sum-stats">
              <Stat value={`${withPotential.length} / ${ers.length}`} label="ERs with potential issue" note={noResult.length ? `${noResult.length} with no result in source` : 'All ERs have results'} alert={withPotential.length > 0} />
              <Stat value={num(flagged.length)} label="Accounts flagged" note={`${num(hits)} ER hits; one account can hit several ERs`} alert={flagged.length > 0} />
              <Stat value={num(confirmed)} label="Actual issues" note={checkedPot ? `${pct(confirmed, checkedPot)} of checked potential` : 'None entered yet'} alert={confirmed > 0} />
              <Stat value={`${verified} / ${withPotential.length}`} label="ERs verified" note={withPotential.length ? `${pct(verified, withPotential.length)} done` : 'Nothing to verify'} />
            </div>
            <Col title="Potential issues by ER">
              {erRows.length ? <BarList rows={erRows} /> : <p className="sum-empty">No potential issues in this area.</p>}
            </Col>
            <Col title="Branches with most flagged accounts">
              <TopList rows={topBy(flagged, 'branch', () => 1).map(([b, n]) => [b, num(n)])} />
              {noResult.length > 0 && (
                <>
                  <p className="sum-list-title">No result in source</p>
                  <p className="sum-empty">{noResult.map((r) => `${r.er.id} ${r.er.description}`).join('; ')}</p>
                </>
              )}
            </Col>
          </>
        ) : <p className="sum-empty">No exception reports for {region}.</p>}
      </Band>

    </>
  );
}
