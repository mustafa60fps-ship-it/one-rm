// One RM Analytics: exception report (ER) breakdown for the selected region.
// Potential issue = accounts whose ER result column in the One RM dataset is filled and not PASS (data/rmErData.ts,
// built by backend/scripts/build_onerm_data.py). An ER with no result column, or an empty one, shows "No result".
// Actual issue = entered by the auditor after checking the potential issues.
// In this mock-up the entries are kept in this browser only (localStorage) and can be
// exported to CSV. In production they should be saved through the API to a SQL Server
// table, with the auditor's user ID and time of entry.
import { useEffect, useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import type { ErDef } from './types';
import { ER_AUDIT_PERIOD, ER_BRANCHES, ER_LIST, ER_POTENTIAL, ER_PRODUCTS, ER_REGIONS, ER_SOURCE } from './data/rmErData';

// Excel files built by backend/scripts/build_onerm_data.py, served from frontend/public/er-sheets/
const erFileUrl = (er: ErDef) => `${import.meta.env.BASE_URL}er-sheets/${er.file}`;

const STORE_KEY = 'oneRm.erActualIssues.v1';
const ALL_BRANCHES = 'All branches';
const firstBranch = (r: string) => (ER_BRANCHES[r] ? ER_BRANCHES[r][0] : ALL_BRANCHES);

/* ---------- saved Actual issue entries ---------- */

/** key = 'branch|ER-xx', or '@Region|ER-xx' / '@All areas|ER-xx' for a whole region */
interface ActualEntry { value: number; updated: string }
type Actuals = Record<string, ActualEntry>;
type SetActual = (where: string, erId: string, value: number | null) => void;

export function loadActuals(): Actuals {
  try {
    return JSON.parse(window.localStorage.getItem(STORE_KEY) || 'null') || {};
  } catch {
    return {};
  }
}

function useActuals(): [Actuals, SetActual] {
  const [actuals, setActuals] = useState<Actuals>(loadActuals);
  useEffect(() => {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(actuals));
    } catch {
      /* storage blocked: entries stay until the page is closed */
    }
  }, [actuals]);
  const setActual: SetActual = (branch, erId, value) =>
    setActuals((prev) => {
      const next = { ...prev };
      const key = `${branch}|${erId}`;
      if (value === null) delete next[key];
      else next[key] = { value, updated: new Date().toISOString() };
      return next;
    });
  return [actuals, setActual];
}

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const hitRate = (actual: number, potential: number | null) => (potential ? `${Math.round((actual / potential) * 100)}%` : '–');

/* ---------- totals for a set of branches ---------- */

// For one ER across the given branches: potential sum, actual sum, and how many
// branch checks are still pending (potential > 0 but no Actual issue entered).
interface ErTotals {
  potential: number | null; actual: number; toCheck: number; checked: number; checkedPotential: number; pending: number;
  noResult?: boolean;
}

export function erTotals(er: ErDef, branches: string[], actuals: Actuals): ErTotals {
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

/* ---------- CSV export of entered Actual issues ---------- */

function exportCsv(actuals: Actuals) {
  const branchRegion = Object.fromEntries(Object.entries(ER_BRANCHES).flatMap(([r, bs]) => bs.map((b) => [b, r])));
  const erById = Object.fromEntries(ER_LIST.map((e) => [e.id, e]));
  const esc = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [['Region', 'Branch', 'Product', 'ER', 'ER Description', 'Potential Issue', 'Actual Issue', 'Last updated'].map(esc).join(',')];
  Object.entries(actuals)
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([key, entry]) => {
      const [where, erId] = key.split('|');
      const er = erById[erId];
      if (!er) return;
      let regionName;
      let branchName;
      let scopeBranches;
      if (where.startsWith('@')) {
        regionName = where.slice(1);
        branchName = '(all branches)';
        scopeBranches = regionName === 'All areas' ? Object.values(ER_BRANCHES).flat() : ER_BRANCHES[regionName] || [];
      } else {
        if (!ER_POTENTIAL[where]) return;
        regionName = branchRegion[where];
        branchName = where;
        scopeBranches = [where];
      }
      const pot = erTotals(er, scopeBranches, {}).potential;
      lines.push([regionName, branchName, er.product, er.id, er.description, pot == null ? 'No result' : pot, entry.value, new Date(entry.updated).toLocaleString('en-GB')].map(esc).join(','));
    });
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `OneRM_ER_Actual_Issue_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* ---------- one ER row ---------- */

function ActualCell({ scopeKey, er, potential, entry, setActual, branchSum }: {
  scopeKey: string; er: ErDef; potential: number | null; entry?: ActualEntry; setActual: SetActual; branchSum: ErTotals | null;
}) {
  const [draft, setDraft] = useState(entry ? String(entry.value) : '');
  const [error, setError] = useState('');
  useEffect(() => {
    setDraft(entry ? String(entry.value) : '');
    setError('');
  }, [entry, scopeKey]);
  // allowed, but flagged: more confirmed issues than the source flagged
  const warn = entry && potential != null && entry.value > potential ? `Higher than Potential Issue (${potential})` : '';

  // Always editable: auditors type the number of confirmed issues themselves.
  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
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
  else if (warn && entry) note = `${warn} • ${fmtTime(entry.updated)}`;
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

/* ---------- ER sheet: one ER across the branches (or regions) in scope ---------- */

function ErSheet({ er, region, actuals, onClose }: { er: ErDef; region: string; actuals: Actuals; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const wholeBank = region === 'All areas';
  const rows: (ErTotals & { name: string; entry?: ActualEntry })[] = wholeBank
    ? ER_REGIONS.map((r) => ({ name: r, ...erTotals(er, ER_BRANCHES[r], actuals) }))
    : ER_BRANCHES[region].map((b) => ({ name: b, ...erTotals(er, [b], actuals), entry: actuals[`${b}|${er.id}`] }));
  const total = erTotals(er, wholeBank ? Object.values(ER_BRANCHES).flat() : ER_BRANCHES[region], actuals);

  const status = (r: ErTotals) => {
    if (r.noResult) return <span className="rmer-status is-pending">No result in source</span>;
    if (r.toCheck === 0) return <span className="rmer-status is-na">No potential issue</span>;
    if (r.pending === 0) return <span className="rmer-status is-done">Verified</span>;
    if (r.checked > 0) return <span className="rmer-status is-part">{r.checked} of {r.toCheck} checked</span>;
    return <span className="rmer-status is-pending">Pending</span>;
  };

  return createPortal(
    <div className="rmer-modal-backdrop" onClick={onClose}>
      <div className="rmer-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`ER sheet ${er.id}`}>
        <div className="rmer-modal-head">
          <div>
            <span className="rmer-modal-id">{er.id} • {er.product} • {wholeBank ? 'All regions' : region}</span>
            <h3>{er.description}</h3>
          </div>
          <button className="link-btn" onClick={onClose}>Close</button>
        </div>
        <div className={'rmer-basis' + (er.status === 'result' ? ' is-rule' : '')}>
          {er.status === 'result' && (
            <>
              Read from column <b>{er.column}</b> in {ER_SOURCE.source}. Values found:{' '}
              {Object.entries(er.values).map(([k, n]) => `${k} ${n.toLocaleString('en-US')}`).join(', ')}.
              A potential issue is a filled value other than PASS.
              {er.rule && <span className="rmer-rule">Rule (from the file's Alert Rules sheet): {er.rule}{er.rowsTested ? ` Rows tested: ${er.rowsTested}.` : ''}</span>}
            </>
          )}
          {er.status === 'empty' && (
            <>Column <b>{er.column}</b> exists in {ER_SOURCE.source} but is empty in every row, so this ER has no result yet.</>
          )}
          {er.status === 'missing' && (
            <>{ER_SOURCE.source} has no result column for this ER, so it has no result yet. The dataset needs a column for it.</>
          )}
        </div>
        <div className="rmer-modal-kpis">
          <div><b>{total.potential == null ? 'No result' : total.potential}</b><span>Potential Issue</span></div>
          <div><b>{total.checked ? total.actual : 'xx'}</b><span>Actual Issue</span></div>
          <div><b>{total.checked ? hitRate(total.actual, total.checkedPotential) : '–'}</b><span>Hit rate</span></div>
          <div><b>{total.checked}/{total.toCheck}</b><span>{wholeBank ? 'Branch checks done' : 'Branches checked'}</span></div>
        </div>
        <table className="rmer-sheet-table">
          <thead>
            <tr>
              <th className="left">{wholeBank ? 'Region' : 'Branch'}</th>
              <th>Potential Issue</th>
              <th>Actual Issue</th>
              <th>Hit rate</th>
              <th className="left">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <td className="left">{r.name}</td>
                <td>{r.potential == null ? '–' : r.potential}</td>
                <td>{r.checked ? r.actual : r.toCheck ? 'xx' : '–'}</td>
                <td>{r.checked ? hitRate(r.actual, r.checkedPotential) : '–'}</td>
                <td className="left">{status(r)}{r.entry && <span className="rmer-actual-note"> • {fmtTime(r.entry.updated)}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="rmer-download">
          <div>
            <b>Flagged accounts behind these numbers</b>
            <span>
              Excel with every account flagged for this ER in {ER_SOURCE.source} (all regions; filter by Region or
              Branch_Name), plus Actual Issue (Y/N) and Auditor note columns. The Read_Me sheet says where the result
              comes from. {er.status === 'result' ? '' : 'This ER has no result in the source, so the list is empty.'}
            </span>
          </div>
          <a className="rmer-download-btn" href={erFileUrl(er)} download={`${er.id} ${er.description}.xlsx`}>
            Download ER data (Excel)
          </a>
        </div>
        <p className="rmer-modal-foot">
          Hit rate = Actual Issue ÷ Potential Issue of the branches already checked. A low hit rate means the ER rule flags many items that turn out
          to be fine, so the rule may need tuning. Account-level details are only in the Excel download, not on screen.
          Source: {ER_SOURCE.source} (dummy data). Region and branch grouping from {ER_SOURCE.mapping}.
        </p>
      </div>
    </div>,
    document.body,
  );
}

/* ---------- the section ---------- */

export function ErBreakdown({ region }: { region: string }) {
  const wholeBank = region === 'All areas';
  const branchOptions = wholeBank ? [] : ER_BRANCHES[region] || [];
  const [branch, setBranch] = useState(firstBranch(region));
  const [product, setProduct] = useState(ER_PRODUCTS[0]);
  const [actuals, setActual] = useActuals();
  const [sheet, setSheet] = useState<ErDef | null>(null);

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
  const withPotential = rows.filter((r) => (r.potential ?? 0) > 0);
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
  const savedCount = Object.keys(actuals).length;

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
        <button className="rmer-export" onClick={() => exportCsv(actuals)} disabled={!savedCount} title="Download every Actual Issue entered so far">
          Export Actual Issue (CSV){savedCount ? ` • ${savedCount}` : ''}
        </button>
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
        <li><b>2</b> Verify the flagged accounts off the dashboard (Go to ER Sheet → Download ER data)</li>
        <li><b>3</b> Type the number of confirmed issues in Actual Issue</li>
      </ol>

      <div className="rmer-divider"><span>ER Breakdown</span></div>
      <p className="rmer-scope">{scopeLabel} • {product}</p>

      <table className="rmer-table">
        <thead>
          <tr>
            <th className="rmer-col-n" />
            <th className="left">ER Description</th>
            <th>Potential Issue</th>
            <th>Actual Issue</th>
            <th>Hit rate</th>
            <th>Link to ER</th>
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
              <td className="rmer-hit">{(r.entry || r.branchSum) && r.potential ? hitRate(r.actual, r.entry ? r.potential : r.checkedPotential) : '–'}</td>
              <td><button className="rmer-go" onClick={() => setSheet(r.er)}>Go to ER Sheet</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="rmer-foot">
        Potential Issue: accounts whose ER result column in {ER_SOURCE.source} is filled and not PASS (read with Python;
        later from SQL). "No result" = the source has no column for that ER, or the column is empty. Actual Issue: entered by
        the auditor after verification, kept in this browser only in the prototype. Hit rate = Actual Issue ÷ Potential Issue,
        counting only what has been checked. Branch to region grouping: {ER_SOURCE.mapping} (assumption).
      </p>

      {sheet && <ErSheet er={sheet} region={region} actuals={actuals} onClose={() => setSheet(null)} />}
    </section>
  );
}
