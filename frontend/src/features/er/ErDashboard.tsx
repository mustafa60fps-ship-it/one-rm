// CA Platform: ER dashboard. Fetched from the backend /api/v1/er/dashboard/.
import { useMemo, useState, type ReactNode } from 'react';
import type { Go } from '../../types/navigation';
import { Page, ApiNotice, COLORS } from '../../components/ui';
import { Section, SampleTag, VBars, TrackBars, DataTable, Slicer, LineTrend, DonutChart } from '../../components/charts';
import { useApiData } from '../../lib/api';

/* ---------- Rules (change here; keep scripts/build_er_dummy.py in step) ---------- */

export const SELECT_SCORE = 40; // minimum score for "Selected ER"
const SCOPES = ['CCER', 'CDER', 'DBER', 'FDER', 'OPER', 'RR', 'SYER'];
const SBUS = ['Cons Liability', 'Corporate Service', 'Credit Card', 'Mortgage', 'No Product', 'Personal Loan', 'Syariah Staff Loan'];
const CLASSES = ['Increasing', 'Decreasing', 'Stable'];
// Fixed colour per SBU (as in the reference donut), so colours don't shift when filters change
const SBU_COLOR: Record<string, string> = {
  Mortgage: '#6e1f1b', 'Personal Loan': '#a3302a', 'Corporate Service': '#d9473c', 'Credit Card': '#eba59d',
  'Syariah Staff Loan': '#b5aea8', 'Cons Liability': '#4a1512', 'No Product': '#d8cfc9',
};

// Classification from the quarter-on-quarter change in flagged accounts (Q2 2026 -> Q3 2026)
function classify(e: any) {
  const [, , q2, q3] = e.cases;
  if (!q2) return q3 > 0 ? 'Increasing' : 'Stable';
  const t = (q3 - q2) / q2;
  return t > 0.1 ? 'Increasing' : t < -0.1 ? 'Decreasing' : 'Stable';
}

// ER Scoring Matrix
const MATRIX = [
  { factor: 'Trend QoQ', rows: [['>50% increase', 30], ['20%-50% increase', 20], ['0%-20% increase', 10], ['decrease', 0]] },
  { factor: 'Volume Alert', rows: [['>1,000', 25], ['500-1,000', 15], ['<500', 5]] },
  { factor: 'False Positive Hit Rate', rows: [['0 - 10%', 5], ['10 - 25%', 0], ['25 - 50%', -5], ['50 - 75%', -10], ['>75%', -15]] },
  { factor: 'Regulatory Impact', rows: [['Yes', 20]] },
  { factor: 'Financial Impact', rows: [['Yes', 15]] },
  { factor: 'Reviewed in the Last 2 Years', rows: [['Yes', -10]] },
  { factor: 'Never Reviewed', rows: [['Yes', 10]] },
];

function scoreEr(e: any) {
  const [, , q2, q3] = e.cases;
  const total = e.newAccount + e.recurringAccount;
  const trend = q2 ? (q3 - q2) / q2 : q3 ? 1 : 0;
  const growth = trend > 0.5 ? 30 : trend > 0.2 ? 20 : trend >= 0 ? 10 : 0;
  const volume = total > 1000 ? 25 : total >= 500 ? 15 : 5;
  const fpRate = total ? e.falsePositive / total : 0;
  const falsePositive = fpRate <= 0.1 ? 5 : fpRate <= 0.25 ? 0 : fpRate <= 0.5 ? -5 : fpRate <= 0.75 ? -10 : -15;
  const regulatory = e.regulatory ? 20 : 0;
  const financial = e.financial ? 15 : 0;
  const historical = (e.reviewedLast2Years ? -10 : 0) + (e.neverReviewed ? 10 : 0);
  // "s" prefix = score points, so they never overwrite the ER's own fields (e.g. falsePositive count)
  return {
    sGrowth: growth, sVolume: volume, sFalsePositive: falsePositive, sRegulatory: regulatory, sFinancial: financial,
    sHistorical: historical, score: growth + volume + falsePositive + regulatory + financial + historical, total,
  };
}

function StatCard({ value, label, accent }: { value: ReactNode; label: ReactNode; accent?: boolean }) {
  return (
    <div className={'er-card' + (accent ? ' er-card-accent' : '')}>
      <div className="er-card-value">{value}</div>
      <div className="er-card-label">{label}</div>
    </div>
  );
}

const pct1 = (n: number, d: number) => (d ? ((n / d) * 100).toFixed(1) : '0.0');

function downloadCsv(rows: any, currentQuarter: any) {
  const head = ['Rank', 'ER Code', 'ER Scope', 'SBU Flag', 'Classification', 'Description', 'Growth', 'Volume', 'False Positive',
    'Regulatory', 'Financial', 'Historical', 'Score', 'Total Account', 'Selected ER'];
  const esc = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [head.map(esc).join(',')].concat(
    rows.map((r: any) => [r.rank, r.code, r.scope, r.sbu, r.classification, r.description, r.sGrowth, r.sVolume, r.sFalsePositive,
      r.sRegulatory, r.sFinancial, r.sHistorical, r.score, r.total, r.selected ? 'Yes' : 'No'].map(esc).join(',')),
  );
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ER_Ranking_${(currentQuarter || 'export').replace(' ', '_')}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* ---------- Page ---------- */

export function ErDashboard({ go }: { go: Go }) {
  const [scope, setScope] = useState(() => new Set(SCOPES));
  const [sbu, setSbu] = useState(() => new Set(SBUS));
  const [cls, setCls] = useState(() => new Set(CLASSES));
  const [query, setQuery] = useState('CDER006_003');
  const { data: erData, loading, error, reload } = useApiData('/api/v1/er/dashboard/');

  const ers = useMemo(
    () => (erData?.ers || []).map((e: any) => ({ ...e, classification: classify(e), ...scoreEr(e) })),
    [erData],
  );
  const cq = erData?.currentQuarter || '';

  const v = useMemo(() => {
    const filtered = ers.filter((e: any) => scope.has(e.scope) && sbu.has(e.sbu) && cls.has(e.classification));
    const active = filtered.filter((e: any) => e.cases[3] > 0);
    const remaining = active.filter((e: any) => !e.auditedLast3Q);
    const selectedSet = new Set(remaining.filter((e: any) => e.score >= SELECT_SCORE).map((e: any) => e.code));
    const ranked = [...active]
      .sort((a, b) => b.score - a.score || b.total - a.total || a.code.localeCompare(b.code))
      .map((e, i) => ({ ...e, rank: i + 1, selected: selectedSet.has(e.code) }));
    const selected = ranked.filter((e) => e.selected);
    const count = (arr: any, f: any) => arr.filter(f).length;
    const byClass = Object.fromEntries(CLASSES.map((c) => [c, count(filtered, (e: any) => e.classification === c)]));
    const sbuDist = SBUS.map((s) => ({ label: s, value: count(selected, (e: any) => e.sbu === s) }))
      .filter((s) => s.value > 0)
      .sort((a, b) => b.value - a.value);
    const top = (key: any) => [...filtered].sort((a, b) => b[key] - a[key] || a.code.localeCompare(b.code)).slice(0, 10);
    return {
      filtered, active, remaining, ranked, selected, byClass, sbuDist,
      noAccount: count(filtered, (e: any) => e.cases[3] === 0),
      proposed: count(filtered, (e: any) => e.proposedReview),
      tested: count(filtered, (e: any) => e.tested),
      fpEr: count(filtered, (e: any) => e.falsePositive > 0),
      recurringEr: count(filtered, (e: any) => e.recurringAccount > 0),
      exposure: filtered.reduce((s: any, e: any) => s + e.exposureB, 0),
      needConfirmation: count(selected, (e: any) => e.needConfirmation),
      issue: count(selected, (e: any) => e.issue),
      topFp: top('falsePositive'),
      topRecurring: top('recurringIssue'),
      topNew: top('newAccount'),
      trend: (erData?.quarters || []).map((q: any, i: number) => ({ label: q, value: count(filtered, (e: any) => e.cases[i] > 0) })),
    };
  }, [ers, erData, scope, sbu, cls]);

  if (!erData) {
    return (
      <Page title="ER Dashboard" subtitle="CA Platform" backLabel="Back to main menu" onBack={() => go('menu')}>
        <ApiNotice loading={loading} error={error} onRetry={reload} />
      </Page>
    );
  }

  const total = v.filtered.length;
  // One shade per class: dark red Increasing, red Stable, pink Decreasing (dark label on the pink bar)
  const BREAKDOWN_SHADES: Record<string, string> = { Increasing: '#8e1b20', Stable: '#c8323a', Decreasing: '#f2a7b3' };
  const breakdown = ['Increasing', 'Stable', 'Decreasing'].map((c) => ({
    label: c, value: v.byClass[c], color: BREAKDOWN_SHADES[c], textColor: c === 'Decreasing' ? '#7d1f24' : undefined,
  }));
  const breakdownFmt = (x: any) => `${x} (${total ? Math.round((x / total) * 100) : 0}%)`;
  const found = ers.find((e: any) => e.code.toLowerCase() === query.trim().toLowerCase());

  const scopeSlicer = <Slicer title="ER Scope" items={SCOPES} selected={scope} onChange={setScope} />;
  const sbuSlicer = <Slicer title="SBU Flag" items={SBUS} selected={sbu} onChange={setSbu} />;

  const breakdownPanel = (
    <div className="sub-panel">
      <div className="er-chart-head">
        <h3>Breakdown ER Current Quarter</h3>
        <div className="er-mini-box"><span># of ER</span><strong>{total}</strong></div>
      </div>
      <VBars items={breakdown} format={breakdownFmt} color={COLORS.red} lastColor={COLORS.red} height={190} />
    </div>
  );

  return (
    <Page title="ER Dashboard" subtitle={`Position: ${cq}`} backLabel="Back to main menu" onBack={() => go('menu')}>
      <div className="sample-banner">
        <SampleTag text="Dummy data" /> Served via the API (/api/v1/er/dashboard/) until real ER tables are connected in PostgreSQL.
      </div>

      {/* ---------------- Executive Summary ---------------- */}
      <Section n={1} title="Executive Summary">
        <div className="slicer-row slicer-row-2">{scopeSlicer}{sbuSlicer}</div>
        <div className="grid-2-1">
          {breakdownPanel}
          <div className="sub-panel er-highlights">
            {[
              ['ER with No Account', v.noAccount],
              [`ER Proposed Review ${cq}`, v.proposed],
              [`ER Tested in ${cq}`, v.tested],
            ].map(([label, n], i) => (
              <div key={label} className="er-highlight">
                <span className="rank rank-first">{i + 1}</span>
                <span className="er-highlight-label">{label}</span>
                <span className="er-chevron" aria-hidden>›</span>
                <StatCard value={n} label="ER" />
              </div>
            ))}
          </div>
        </div>
      </Section>

      {/* ---------------- ER Scoring Breakdown ---------------- */}
      <Section n={2} title="ER Scoring Breakdown">
        <div className="slicer-row slicer-row-3">
          <Slicer title="Classification" items={CLASSES} selected={cls} onChange={setCls} />
          {scopeSlicer}
          {sbuSlicer}
        </div>
        <div className="grid-2-1">
          <div className="sub-panel">
            <div className="er-rank-wrap">
              <DataTable
                keyField="code"
                rows={v.ranked}
                columns={[
                  { key: 'rank', label: 'Rank', align: 'left' },
                  { key: 'code', label: 'ER Code', align: 'left' },
                  { key: 'sGrowth', label: 'Growth' },
                  { key: 'sVolume', label: 'Volume' },
                  { key: 'sFalsePositive', label: 'False Positive' },
                  { key: 'sRegulatory', label: 'Regulatory' },
                  { key: 'sFinancial', label: 'Financial' },
                  { key: 'sHistorical', label: 'Historical' },
                  { key: 'score', label: 'Score', format: (x) => <strong>{x}</strong>, heat: (_x, r) => (r.selected ? 'bad' : null) },
                ]}
              />
            </div>
            <p className="sub-footnote">
              {v.ranked.length} ER with accounts. Red score: Selected ER (score {SELECT_SCORE} or more, not audited in the last 3 quarters).
            </p>
          </div>
          <div>
            <div className="sub-panel">
              <h3>ER Scoring Matrix</h3>
              <table className="data-table matrix-table">
                <thead>
                  <tr><th className="al">Factors</th><th className="al">Criteria</th><th className="ar">Score</th></tr>
                </thead>
                <tbody>
                  {MATRIX.map((m) =>
                    m.rows.map(([crit, sc], i) => (
                      <tr key={m.factor + crit}>
                        {i === 0 && <td className="al strong" rowSpan={m.rows.length}>{m.factor}</td>}
                        <td className="al">{crit}</td>
                        <td className="ar">{sc}</td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
            <div className="sub-panel">
              <h3>ER SBU Distribution</h3>
              <DonutChart items={v.sbuDist} colors={v.sbuDist.map((s) => SBU_COLOR[s.label])} />
              <p className="er-conclusion">
                {v.sbuDist.length
                  ? <>Based on the criteria, the sample mostly are from <strong>{v.sbuDist[0].label}</strong> with a total of <strong>{v.sbuDist[0].value} ER</strong></>
                  : 'Based on the criteria, no ER is selected as sample.'}
              </p>
              <button className="er-generate" onClick={() => downloadCsv(v.ranked, cq)} disabled={!v.ranked.length}>
                Generate ER
              </button>
            </div>
          </div>
        </div>
      </Section>

      {/* ---------------- Top 10 ER to Highlight ---------------- */}
      <Section n={3} title="Top 10 ER to Highlight">
        <div className="slicer-row slicer-row-2">{scopeSlicer}{sbuSlicer}</div>
        <div className="grid-3-eq">
          {[
            ['Top 10 False Positive ER', 'False Positive', v.topFp, 'falsePositive'],
            ['Top 10 Recurring Issue ER', 'Recurring Issue', v.topRecurring, 'recurringIssue'],
            ['Top 10 New ER', 'New Account', v.topNew, 'newAccount'],
          ].map(([title, col, rows, key]) => [title, col, rows, key] as [string, string, any[], string]).map(([title, col, rows, key]) => (
            <div key={title} className="sub-panel">
              <h3 className="er-top-title">{title}</h3>
              <DataTable
                keyField="code"
                rows={rows}
                columns={[
                  { key: 'code', label: 'ER Code', align: 'left' },
                  { key, label: col, format: (x) => x.toLocaleString('en-US') },
                ]}
              />
            </div>
          ))}
        </div>
      </Section>

      {/* ---------------- ER Detailed Performance ---------------- */}
      <Section n={4} title="ER Detailed Performance">
        <div className="er-search-row">
          <label className="er-search">
            <span aria-hidden>🔍</span>
            <input
              list="er-codes"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ER Code"
              aria-label="ER Code"
            />
            <datalist id="er-codes">
              {ers.map((e: any) => <option key={e.code} value={e.code} />)}
            </datalist>
          </label>
          <span className="er-chevron" aria-hidden>›</span>
          <div className="er-description">{found ? found.description : 'ER Code not found'}</div>
        </div>
        {found && (
          <div className="er-account-row">
            <div className="er-account-label">Account Detail</div>
            <span className="er-chevron" aria-hidden>›</span>
            <StatCard value={found.total.toLocaleString('en-US')} label="Total Account" accent />
            <span className="er-op">=</span>
            <StatCard value={found.newAccount.toLocaleString('en-US')} label="New Account" accent />
            <span className="er-op">+</span>
            <StatCard value={found.recurringAccount.toLocaleString('en-US')} label="Recurring Account" accent />
            <span className="er-divider" />
            <StatCard value={found.falsePositive.toLocaleString('en-US')} label="False Positive" accent />
            <StatCard value={found.recurringIssue.toLocaleString('en-US')} label="Recurring Issue" accent />
            <StatCard value={found.missingAccount.toLocaleString('en-US')} label="Missing Account" accent />
          </div>
        )}
      </Section>

      {/* ---------------- ER Condition Reporting ---------------- */}
      <Section n={5} title="ER Condition Reporting">
        <div className="er-condition-row">
          <StatCard value={total} label="Total ER" accent />
          <span className="er-chevron" aria-hidden>›</span>
          <StatCard value={v.fpEr} label="False Positive" accent />
          <StatCard value={v.recurringEr} label="Recurring ER" accent />
          <StatCard value={v.noAccount} label="No Account" accent />
          <span className="er-divider" />
          <StatCard value={`${Math.round(v.exposure)} Bio`} label="Current Exposure" accent />
        </div>
        <div className="grid-1-1">
          <div className="sub-panel">
            <h3>Total Case Trend</h3>
            <LineTrend points={v.trend} />
          </div>
          {breakdownPanel}
        </div>
        <div className="sub-panel er-waterfall">
          <h3>ER Waterfall Breakdown</h3>
          <TrackBars
            items={[
              { label: 'Total ER', value: total },
              { label: 'Exclude No Account', value: v.active.length },
              { label: 'Last 3 Quarters Audited ER', value: v.remaining.length },
              { label: 'Selected ER', value: v.selected.length },
              { label: 'Need Confirmation', value: v.needConfirmation },
              { label: 'Issue', value: v.issue },
            ].map((x) => ({ ...x, color: 'red' }))}
            max={Math.max(1, total)}
            format={(x) => `${x} (${pct1(x, total)}%)`}
          />
        </div>
      </Section>
    </Page>
  );
}
