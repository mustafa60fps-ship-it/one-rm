// One RM Analytics: exception report (ER) breakdown for the selected region.
// Potential issue = accounts whose ER result column in the One RM dataset is filled and not PASS (rmErData.js,
// built by scripts/build_onerm_data.py). An ER with no result column, or an empty one, shows "No result".
// Actual issue = entered by the auditor after checking the potential issues.
// In this mock-up the entries are kept in this browser only (localStorage) and go into the
// PDF reports. In production they should be saved through the API to a SQL Server
// table, with the auditor's user ID and time of entry.
import { useEffect, useState } from 'react';
import { ER_AUDIT_PERIOD, ER_BRANCHES, ER_LIST, ER_POTENTIAL, ER_PRODUCTS, ER_SOURCE } from './rmErData';
import { ErReport } from './bulletin';
import { ACCOUNTS } from './rmAccounts';
import { downloadXlsx } from './xlsxWriter';

const STORE_KEY = 'oneRm.erActualIssues.v1';
const ALL_BRANCHES = 'All branches';
const firstBranch = (r) => (ER_BRANCHES[r] ? ER_BRANCHES[r][0] : ALL_BRANCHES);

/* ---------- saved Actual issue entries ---------- */

export function loadActuals() {
  try {
    return JSON.parse(window.localStorage.getItem(STORE_KEY)) || {};
  } catch {
    return {};
  }
}

function useActuals() {
  const [actuals, setActuals] = useState(loadActuals);
  useEffect(() => {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(actuals));
    } catch {
      /* storage blocked: entries stay until the page is closed */
    }
  }, [actuals]);
  const setActual = (branch, erId, value) =>
    setActuals((prev) => {
      const next = { ...prev };
      const key = `${branch}|${erId}`;
      if (value === null) delete next[key];
      else next[key] = { value, updated: new Date().toISOString() };
      return next;
    });
  return [actuals, setActual];
}

/* ---------- auditor's work status per ER, same keys as Actual issue ---------- */

const STATUS_KEY = 'oneRm.erStatus.v1';
const ER_STATUS = ['Not done', 'In progress', 'Done']; // index = sl-check-N colour

function useErStatus() {
  const [map, setMap] = useState(() => {
    try {
      return JSON.parse(window.localStorage.getItem(STATUS_KEY)) || {};
    } catch {
      return {};
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(STATUS_KEY, JSON.stringify(map));
    } catch {
      /* storage blocked: statuses stay until the page is closed */
    }
  }, [map]);
  return [map, (key, status) => setMap((prev) => ({ ...prev, [key]: status }))];
}

const fmtTime = (iso) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/* ---------- totals for a set of branches ---------- */

// For one ER across the given branches: potential sum, actual sum, and how many
// branch checks are still pending (potential > 0 but no Actual issue entered).
export function erTotals(er, branches, actuals) {
  // The source has no result for this ER: nothing to count or check
  if (er.status !== 'result') {
    return { potential: null, actual: 0, toCheck: 0, checked: 0, checkedPotential: 0, pending: 0, noResult: true };
  }
  let potential = 0;
  let actual = 0;
  let toCheck = 0;
  let checked = 0;
  let checkedPotential = 0;
  branches.forEach((b) => {
    const p = (ER_POTENTIAL[b] && ER_POTENTIAL[b][er.id]) || 0;
    potential += p;
    if (p > 0) {
      toCheck += 1;
      const a = actuals[`${b}|${er.id}`];
      if (a) {
        checked += 1;
        actual += a.value;
        checkedPotential += p;
      }
    }
  });
  return { potential, actual, toCheck, checked, checkedPotential, pending: toCheck - checked };
}

/* ---------- one ER row ---------- */

function ActualCell({ scopeKey, er, potential, entry, setActual, branchSum }) {
  const [draft, setDraft] = useState(entry ? String(entry.value) : '');
  const [error, setError] = useState('');
  useEffect(() => {
    setDraft(entry ? String(entry.value) : '');
    setError('');
  }, [entry, scopeKey]);
  // allowed, but flagged: more confirmed issues than the source flagged
  const warn = entry && potential != null && entry.value > potential ? `Higher than Potential Issue (${potential})` : '';

  // Always editable: auditors type the number of confirmed issues themselves.
  const onChange = (e) => {
    const text = e.target.value.trim();
    setDraft(e.target.value);
    if (text === '') {
      setError('');
      setActual(scopeKey, er.id, null);
      return;
    }
    if (!/^\d+$/.test(text)) {
      setError('Numbers only (0, 1, 2 ...)');
      return;
    }
    setError('');
    setActual(scopeKey, er.id, Number(text));
  };

  let note = 'Type the confirmed number';
  if (error) note = error;
  else if (warn) note = `${warn} • ${fmtTime(entry.updated)}`;
  else if (entry) note = `Updated ${fmtTime(entry.updated)}`;
  else if (branchSum) note = `Branch entries: ${branchSum.actual} (${branchSum.checked} of ${branchSum.toCheck} branches)`;
  else if (potential == null) note = 'No result in source; manual entry';

  return (
    <div className="rmer-actual-input">
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="xx"
        value={draft}
        onChange={onChange}
        className={(error ? 'has-error ' : warn ? 'has-warn ' : '') + (entry ? 'is-set' : '')}
        aria-label={`Actual Issue for ${er.description}`}
      />
      <span className={'rmer-actual-note' + (error ? ' is-error' : warn ? ' is-warn' : '')}>{note}</span>
    </div>
  );
}

/* ---------- the section ---------- */

export function ErBreakdown({ region }) {
  const wholeBank = region === 'All areas';
  const branchOptions = wholeBank ? [] : ER_BRANCHES[region] || [];
  const [branch, setBranch] = useState(firstBranch(region));
  const [product, setProduct] = useState(ER_PRODUCTS[0]);
  const [actuals, setActual] = useActuals();
  const [statuses, setStatus] = useErStatus();
  const [report, setReport] = useState(false); // PDF preview open

  // A branch from another region is not valid after the region changes.
  // Open on the first branch, where Actual Issue can be typed in.
  useEffect(() => setBranch(firstBranch(region)), [region]);

  if (!wholeBank && !ER_BRANCHES[region]) {
    return (
      <section className="rmer-section">
        <div className="rmer-banner">
          <span className="rmer-banner-title">One RM Analytics Testing &amp; Sample - {product} {region}</span>
          <span className="rmer-banner-period">{ER_AUDIT_PERIOD}</span>
        </div>
        <p className="rmer-empty">No accounts for {region} in {ER_SOURCE.source}, so there are no exception reports to show for this region.</p>
      </section>
    );
  }

  const singleBranch = !wholeBank && branch !== ALL_BRANCHES;
  const branches = wholeBank ? Object.values(ER_BRANCHES).flat() : singleBranch ? [branch] : branchOptions;
  const ers = ER_LIST.filter((e) => e.product === product);

  // Actual Issue is stored per view: one branch, a whole region ("@Region") or all areas ("@All areas")
  const scopeKey = singleBranch ? branch : `@${region}`;
  const rows = ers.map((er) => {
    const t = erTotals(er, branches, actuals);
    const entry = actuals[`${scopeKey}|${er.id}`];
    const branchSum = !singleBranch && t.checked > 0 ? t : null;
    // what this view counts as entered: its own entry, otherwise the branch entries added up
    const actual = entry ? entry.value : branchSum ? t.actual : 0;
    const done = Boolean(entry) || Boolean(branchSum && t.pending === 0);
    return { er, ...t, entry, branchSum, actual, done };
  });
  const withPotential = rows.filter((r) => r.potential > 0);
  const noPotential = rows.filter((r) => r.potential === 0);
  const noResult = rows.filter((r) => r.potential == null);
  const confirmed = rows.filter((r) => r.actual > 0);
  const anyEntered = rows.some((r) => r.entry || r.branchSum);
  const flaggedItems = rows.reduce((s, r) => s + (r.potential || 0), 0);
  const actualItems = rows.reduce((s, r) => s + r.actual, 0);
  const checks = withPotential.length;
  const checksDone = withPotential.filter((r) => r.done).length;
  const progress = checks ? Math.round((checksDone / checks) * 100) : null; // null: nothing to verify

  const scopeLabel = wholeBank ? 'All regions' : singleBranch ? branch : `${region}, all branches`;

  // Exports: every account in this view that an ER flags (account.ers bit i = ER_LIST[i]), grouped by ER
  const inView = new Set(branches);
  const flaggedByEr = () => ers
    .map((er) => {
      const bit = 1 << ER_LIST.indexOf(er);
      return { er, accounts: ACCOUNTS.filter((a) => (a.ers & bit) && inView.has(a.branch)) };
    })
    .filter((g) => g.accounts.length);
  const statusOf = (er) => statuses[`${scopeKey}|${er.id}`] || ER_STATUS[0];

  // Excel: one sheet per ER with its flagged accounts, after a Summary sheet
  const exportExcel = () => {
    const groups = flaggedByEr();
    const columns = [
      { header: 'No', width: 6 }, { header: 'Region', width: 22 }, { header: 'City', width: 13 }, { header: 'Branch_Code', width: 11 },
      { header: 'Branch_Name', width: 24 }, { header: 'Sales RCS', width: 20 }, { header: 'Account_No', width: 18 },
      { header: 'Customer_CIF', width: 13 }, { header: 'Customer_Name', width: 22 }, { header: 'Product_Description', width: 30 },
      { header: 'Facility_Purpose', width: 26 }, { header: 'Kolektibilitas', width: 9 }, { header: 'Days_Past_Due', width: 9 },
      { header: 'Plafond (IDR)', width: 16, type: 'number' }, { header: 'Outstanding (IDR)', width: 16, type: 'number' },
      { header: 'Open_Date', width: 12, type: 'date' },
      { header: 'Actual Issue (Y/N)', width: 12, type: 'input', list: ['Y', 'N'] }, { header: 'Auditor note', width: 32, type: 'input' },
    ];
    // Excel sheet names: at most 31 characters, none of : \ / ? * [ ] (and no & to keep the XML simple)
    const sheetName = (er) => `${er.id} ${er.description}`.replace(/[:\\/?*[\]&]/g, ' ').slice(0, 31).trim();
    const summary = {
      name: 'Summary',
      columns: [
        { header: 'ER', width: 8 }, { header: 'ER Description', width: 50 }, { header: 'Sheet', width: 34 },
        { header: 'Flagged accounts', width: 16, type: 'number' }, { header: 'Actual Issue', width: 12 }, { header: 'Status', width: 12 },
      ],
      rows: rows.map((r) => {
        const g = groups.find((x) => x.er === r.er);
        return [r.er.id, r.er.description, g ? sheetName(r.er) : (r.potential == null ? 'No result in source' : 'No flagged accounts'),
          g ? g.accounts.length : 0, r.entry || r.branchSum ? r.actual : '', statusOf(r.er)];
      }),
    };
    const info = [
      ['Report', 'One RM Analytics Testing: accounts with potential issues, one sheet per ER'],
      ['Scope', `${scopeLabel} • ${product} • ${ER_AUDIT_PERIOD}`],
      ['Potential issue', 'The ER result column in the source is filled and not PASS. An account flagged by several ERs is on each of those sheets.'],
      ['Source', `${ER_SOURCE.source}; Region and City from ${ER_SOURCE.mapping} (assumption)`],
      ['Downloaded', new Date().toLocaleString('en-GB')],
      ['Important', 'DUMMY DATA for the dashboard mock-up. All records are synthetic.'],
    ];
    downloadXlsx(`ER Testing - ${product} - ${scopeLabel} - ${new Date().toISOString().slice(0, 10)}.xlsx`, [
      summary,
      ...groups.map(({ er, accounts }) => ({
        name: sheetName(er),
        columns,
        rows: accounts.map((a, i) => [
          i + 1, a.region, a.city, a.branchCode, a.branch, a.sales, a.account, a.cif, a.name, a.product, a.purpose,
          a.kol, a.dpd, Math.round(a.plafondJt * 1e6), Math.round(a.osJt * 1e6), a.openDate, '', '',
        ]),
      })),
      { name: 'Read_Me', columns: [{ header: '', width: 22, type: 'bold' }, { header: '', width: 100, type: 'wrap' }], rows: info, table: false },
    ]);
  };

  return (
    <section className="rmer-section">
      <div className="rmer-banner">
        <span className="rmer-banner-title">One RM Analytics Testing &amp; Sample - {product} {singleBranch ? branch : wholeBank ? 'All regions' : region}</span>
        <span className="rmer-banner-period">{ER_AUDIT_PERIOD}</span>
      </div>

      <div className="rmer-toolbar">
        <div className="rmer-field">
          <label htmlFor="rmer-product">Product</label>
          <select id="rmer-product" value={product} onChange={(e) => setProduct(e.target.value)}>
            {ER_PRODUCTS.map((p) => <option key={p}>{p}</option>)}
          </select>
        </div>
        <div className="rmer-field">
          <label htmlFor="rmer-branch">Branch</label>
          <select id="rmer-branch" value={branch} onChange={(e) => setBranch(e.target.value)} disabled={wholeBank}>
            <option>{ALL_BRANCHES}</option>
            {branchOptions.map((b) => <option key={b}>{b}</option>)}
          </select>
        </div>
        <span className="rmer-toolbar-note">
          {singleBranch
            ? 'Type the Actual Issue after verifying the potential issues for each ER.'
            : `Type the Actual Issue for ${wholeBank ? 'all areas' : `${region} as a whole`}, or pick a branch to enter it per branch.`}
        </span>
      </div>

      <div className="rmer-flow">
        <div className="rmer-card"><b>{rows.length}</b><span>Total ER</span></div>
        <span className="rmer-chevron" aria-hidden>›</span>
        <div className="rmer-card-pair">
          <div className="rmer-card"><b className="is-red">{noPotential.length}</b><span>No Potential Issue</span>{noResult.length > 0 && <em>{noResult.length} ER with no result in source</em>}</div>
          <div className="rmer-card"><b className="is-red">{withPotential.length}</b><span>Potential Issue</span><em>{flaggedItems} items flagged</em></div>
        </div>
        <span className="rmer-chevron" aria-hidden>›</span>
        <div className="rmer-card rmer-card-actual">
          <b>{anyEntered ? confirmed.length : 'xx'}</b>
          <span>Actual Issue</span>
          <em>{anyEntered ? `${actualItems} items confirmed` : 'Not verified yet'}</em>
        </div>
        <div className="rmer-progress">
          <span className="rmer-progress-label">Verification progress</span>
          <span className="rmer-progress-value">{progress == null ? '–' : `${progress}%`}</span>
          <span className="rmer-progress-track"><span style={{ width: `${progress || 0}%` }} /></span>
          <span className="rmer-progress-note">
            {progress == null ? 'Nothing to verify: no potential issues in the source' : `${checksDone} of ${checks} ERs with potential issues verified`}
          </span>
        </div>
      </div>

      <ol className="rmer-steps">
        <li><b>1</b> Read the Potential Issue for each ER</li>
        <li><b>2</b> Verify the flagged accounts off the dashboard</li>
        <li><b>3</b> Type the number of confirmed issues in Actual Issue</li>
      </ol>

      <div className="rmer-divider"><span>ER Breakdown</span></div>
      <div className="rmer-report-bar">
        <p className="rmer-scope">{scopeLabel} • {product}</p>
        <button type="button" className="export-btn" onClick={() => setReport(true)}>Export to PDF</button>
        <button type="button" className="export-btn" onClick={exportExcel}>Export to Excel</button>
      </div>

      <table className="rmer-table">
        <thead>
          <tr>
            <th className="rmer-col-n" />
            <th className="left">ER Description</th>
            <th>Potential Issue</th>
            <th>Actual Issue</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.er.id}>
              <td className="rmer-col-n"><span className="rmer-n">{i + 1}</span></td>
              <td className="left rmer-desc">
                {r.er.description}
                <span className="rmer-col">{r.er.column ? `Source column: ${r.er.column}` : 'No result column in the source'}{r.er.status === 'empty' ? ' (empty)' : ''}</span>
              </td>
              <td>
                {r.potential == null
                  ? <span className="rmer-potential is-none">No result</span>
                  : <span className={'rmer-potential' + (r.potential ? '' : ' is-zero')}>{r.potential}</span>}
              </td>
              <td>
                <ActualCell
                  scopeKey={scopeKey}
                  er={r.er}
                  potential={r.potential}
                  entry={r.entry}
                  setActual={setActual}
                  branchSum={r.branchSum}
                />
              </td>
              <td>
                {(() => {
                  const key = `${scopeKey}|${r.er.id}`;
                  const st = statuses[key] || ER_STATUS[0];
                  return (
                    <select className={`sl-check sl-check-${ER_STATUS.indexOf(st)}`} value={st} onChange={(e) => setStatus(key, e.target.value)} aria-label={`Status ${r.er.description}`}>
                      {ER_STATUS.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  );
                })()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="rmer-foot">
        Potential Issue: accounts whose ER result column in {ER_SOURCE.source} is filled and not PASS (read with Python;
        later from SQL). "No result" = the source has no column for that ER, or the column is empty. Actual Issue: entered by
        the auditor after verification. Status: the auditor's progress on each ER (Not done / In progress / Done). Both are kept
        in this browser only in the prototype. Branch to region grouping: {ER_SOURCE.mapping} (assumption).
      </p>

      {report && (
        <ErReport
          scope={scopeLabel}
          product={product}
          period={ER_AUDIT_PERIOD}
          onClose={() => setReport(false)}
          summary={[
            { label: 'Total ER', value: rows.length },
            { label: 'No Potential Issue', value: noPotential.length, note: noResult.length ? `${noResult.length} ER with no result in source` : '', alert: true },
            { label: 'Potential Issue', value: withPotential.length, note: `${flaggedItems} items flagged`, alert: true },
            { label: 'Actual Issue', value: anyEntered ? confirmed.length : 'xx', note: anyEntered ? `${actualItems} items confirmed` : 'Not verified yet' },
            {
              label: 'Verification progress',
              value: progress == null ? '–' : `${progress}%`,
              note: progress == null ? 'Nothing to verify: no potential issues in the source' : `${checksDone} of ${checks} ERs with potential issues verified`,
            },
          ]}
          rows={rows.map((r) => ({
            id: r.er.id,
            description: r.er.description,
            potential: r.potential,
            actual: r.actual,
            entered: Boolean(r.entry || r.branchSum),
            status: statusOf(r.er),
          }))}
          flagged={flaggedByEr().flatMap(({ er, accounts }) => accounts.map((a) => ({
            erId: er.id, erDesc: er.description, region: a.region, branch: a.branch, account: a.account,
            customer: a.name, product: a.product, kol: a.kol, osJt: a.osJt, openDate: a.openDate,
          })))}
        />
      )}
    </section>
  );
}
