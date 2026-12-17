// One RM Analytics: "Sample" tab.
// Auditors pick and track the mortgage accounts to check: filter by location, people, risk, value and time,
// cap the sample per branch and per sales, set the check status of each account, and download the list as Excel.
// Data: data/rmSampleData.ts, built by backend/scripts/build_onerm_data.py from the One RM dataset only (no invented values).
// Figures the dataset does not have are shown as "Not in data" (e.g. a product vs purpose mismatch flag).
// Check status per account is kept in this browser only (localStorage) in the mock-up.
import { useEffect, useMemo, useRef, useState } from 'react';
import { SAMPLE_META } from './data/rmSampleData';
import { ACCOUNTS, type Account } from './accounts';
import { downloadXlsx, type CellValue, type XlsxColumn } from '../../lib/xlsxWriter';

const M = SAMPLE_META;

const KOL_OPTIONS = ['Kol 1', 'Kol 2', 'Kol 3', 'Kol 4', 'Kol 5'];
const ACCOUNT_STATUS = M.statuses; // only the statuses present in the source (Status 1 = Aktif, 2 = Lunas)
const MISMATCH = M.mismatchAvailable; // false: the source has no product vs purpose mismatch flag
const BUCKETS = [
  { id: 'lt500', label: '< Rp 500 Jt', test: (os: number) => os < 500 },
  { id: '500to1m', label: 'Rp 500 Jt - 1 M', test: (os: number) => os >= 500 && os <= 1000 },
  { id: 'gt1m', label: '> Rp 1 M', test: (os: number) => os > 1000 },
];
const CHECK_STATUS = ['Belum Dicek', 'Sedang Dicek', 'Selesai', 'Ada Temuan'];
const DONE = new Set(['Selesai', 'Ada Temuan']);
const CHECK_KEY = 'oneRm.sampleCheckStatus.v1';
const SHOW_MAX = 300;

/* ---------- number formats (Indonesian style) ---------- */

const id1 = (v: number) => v.toLocaleString('id-ID', { maximumFractionDigits: 1 });
const rpJt = (jt: number) => `Rp ${Math.round(jt).toLocaleString('id-ID')} Jt`;
const rpShort = (jt: number) => (jt >= 1000 ? `Rp ${id1(jt / 1000)} M` : `Rp ${id1(jt)} Jt`);
const fmtDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

/* ---------- accounts, decoded once (shared with the Auditee Profile tab) ---------- */

const DETAIL: Record<string, (a: Account) => string> = {
  docAccuracy: (a) => a.purpose || 'Empty in source',
  highRisk: (a) => `DPD ${a.dpd}, Kol ${a.kol}`,
  prewash: (a) => `Parked at ${a.parking}`,
  commission: (a) => (a.developer ? `${a.developer}${a.devCategory ? ` (${a.devCategory})` : ''}` : `${a.referal} (name empty in source)`),
};

/* ---------- small UI pieces ---------- */

function MultiSelect({ id, label, options, value, onChange, placeholder = 'All' }: {
  id: string; label: string; options: string[]; value: string[]; onChange: (v: string[]) => void; placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const toggle = (o: string) => onChange(value.includes(o) ? value.filter((v) => v !== o) : [...value, o]);
  const text = value.length === 0 ? placeholder : value.length === 1 ? value[0] : `${value.length} selected`;
  return (
    <div className="sf-field" ref={ref}>
      <label htmlFor={id}>{label}</label>
      <button id={id} type="button" className={'sf-multi' + (value.length ? ' has-value' : '')} onClick={() => setOpen(!open)} disabled={!options.length}>
        <span>{options.length ? text : 'No options'}</span>
        <i aria-hidden>▾</i>
      </button>
      {open && (
        <div className="sf-pop">
          <div className="sf-pop-head">
            <button type="button" onClick={() => onChange(options.slice())}>Select all</button>
            <button type="button" onClick={() => onChange([])}>Clear</button>
          </div>
          <div className="sf-pop-list">
            {options.map((o) => (
              <label key={o} className="sf-opt">
                <input type="checkbox" checked={value.includes(o)} onChange={() => toggle(o)} />
                <span>{o}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** account number -> check status ('Belum Dicek' is not stored) */
type CheckMap = Record<string, string>;

function useCheckStatus(): [CheckMap, (account: string, status: string) => void] {
  const [map, setMap] = useState<CheckMap>(() => {
    try {
      return JSON.parse(window.localStorage.getItem(CHECK_KEY) || 'null') || {};
    } catch {
      return {};
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(CHECK_KEY, JSON.stringify(map));
    } catch {
      /* storage blocked: statuses last until the page is closed */
    }
  }, [map]);
  const set = (account: string, status: string) =>
    setMap((prev) => {
      const next = { ...prev };
      if (status === 'Belum Dicek') delete next[account];
      else next[account] = status;
      return next;
    });
  return [map, set];
}

const uniq = <T,>(arr: T[]) => [...new Set(arr)];

/* ---------- the tab ---------- */

interface Filters {
  cities: string[]; branches: string[]; sales: string[]; kols: string[]; statuses: string[]; buckets: string[]; checks: string[];
  from: string; to: string; mismatchOnly: boolean; search: string; branchLimit: string; salesLimit: string;
}

const EMPTY: Filters = {
  cities: [], branches: [], sales: [], kols: [], statuses: [], buckets: [], checks: [],
  from: M.auditFrom, to: M.auditTo, mismatchOnly: false, search: '', branchLimit: '', salesLimit: '',
};

export function SampleTab({ region, setRegion, regions }: { region: string; setRegion: (r: string) => void; regions: string[] }) {
  const [typeId, setTypeId] = useState(M.types[0].id);
  const [f, setF] = useState(EMPTY);
  const [collapsed, setCollapsed] = useState(false);
  const [checks, setCheck] = useCheckStatus();
  const set = (patch: Partial<Filters>) => setF((prev) => ({ ...prev, ...patch }));

  const type = M.types.find((t) => t.id === typeId) ?? M.types[0];
  const typeBit = 1 << M.types.indexOf(type);
  const wholeBank = region === 'All areas';
  const scope = wholeBank ? 'All regions' : region;

  // Location options cascade: Area -> City -> Branch -> Sales
  const inArea = useMemo(() => ACCOUNTS.filter((a) => wholeBank || a.region === region), [region, wholeBank]);
  const cityOptions = useMemo(() => uniq(M.branches.filter((b) => wholeBank || b.region === region).map((b) => b.city)), [region, wholeBank]);
  const branchOptions = useMemo(
    () => M.branches.filter((b) => (wholeBank || b.region === region) && (!f.cities.length || f.cities.includes(b.city))).map((b) => b.name),
    [region, wholeBank, f.cities],
  );
  const salesOptions = useMemo(
    () => uniq(inArea.filter((a) => branchOptions.includes(a.branch) && (!f.branches.length || f.branches.includes(a.branch))).map((a) => a.sales)).sort(),
    [inArea, branchOptions, f.branches],
  );

  // Clear choices that no longer exist after a parent filter changes
  useEffect(() => {
    setF((prev) => {
      const cities = prev.cities.filter((c) => cityOptions.includes(c));
      const branches = prev.branches.filter((b) => branchOptions.includes(b));
      const sales = prev.sales.filter((s) => salesOptions.includes(s));
      if (cities.length === prev.cities.length && branches.length === prev.branches.length && sales.length === prev.sales.length) return prev;
      return { ...prev, cities, branches, sales };
    });
  }, [cityOptions, branchOptions, salesOptions]);

  // 1. pool + filters, 2. priority order, 3. branch / sales limits => the sample
  const sample = useMemo(() => {
    const kols = f.kols.map((k) => Number(k.slice(4)));
    const buckets = BUCKETS.filter((b) => f.buckets.includes(b.label));
    const pool = inArea.filter(
      (a) =>
        (a.samples & typeBit) &&
        (!f.cities.length || f.cities.includes(a.city)) &&
        (!f.branches.length || f.branches.includes(a.branch)) &&
        (!f.sales.length || f.sales.includes(a.sales)) &&
        (!kols.length || kols.includes(a.kol)) &&
        (!f.statuses.length || f.statuses.includes(a.status)) &&
        (!buckets.length || buckets.some((b) => b.test(a.osJt))) &&
        (!f.from || a.openDate >= f.from) &&
        (!f.to || a.openDate <= f.to) &&
        (!f.mismatchOnly || a.mismatch),
    );
    // Priority: mismatch first, then highest Kol, then largest outstanding
    // (mismatch is skipped while the source has no mismatch flag)
    pool.sort((x, y) => (MISMATCH ? Number(y.mismatch) - Number(x.mismatch) : 0) || (y.kol - x.kol) || (y.osJt - x.osJt));
    const bl = parseInt(f.branchLimit, 10);
    const sl = parseInt(f.salesLimit, 10);
    if (!(bl > 0) && !(sl > 0)) return pool;
    const perBranch: Record<string, number> = {};
    const perSales: Record<string, number> = {};
    return pool.filter((a) => {
      if (bl > 0 && (perBranch[a.branch] || 0) >= bl) return false;
      if (sl > 0 && (perSales[a.sales] || 0) >= sl) return false;
      perBranch[a.branch] = (perBranch[a.branch] || 0) + 1;
      perSales[a.sales] = (perSales[a.sales] || 0) + 1;
      return true;
    });
  }, [inArea, typeBit, f]);

  // View filters on top of the sample: check status and search
  const statusOf = (a: Account) => checks[a.account] || 'Belum Dicek';
  const q = f.search.trim().toLowerCase();
  const rows = sample.filter(
    (a) =>
      (!f.checks.length || f.checks.includes(statusOf(a))) &&
      (!q || [a.account, a.name, a.branch, a.sales, a.product].some((v) => v.toLowerCase().includes(q))),
  );

  // Summary cards (on the sample)
  const branchCount = uniq(sample.map((a) => a.branch)).length;
  const totalOs = sample.reduce((s, a) => s + a.osJt, 0);
  const mismatchCount = sample.filter((a) => a.mismatch).length;
  const done = sample.filter((a) => DONE.has(statusOf(a))).length;
  const findings = sample.filter((a) => statusOf(a) === 'Ada Temuan').length;
  const progress = sample.length ? Math.round((done / sample.length) * 100) : 0;

  // Active filter chips
  const chips = [
    ...(f.cities.length ? [{ k: 'cities', text: `City: ${f.cities.join(', ')}`, clear: { cities: [] } }] : []),
    ...(f.branches.length ? [{ k: 'branches', text: `Branch: ${f.branches.join(', ')}`, clear: { branches: [] } }] : []),
    ...(f.sales.length ? [{ k: 'sales', text: `Sales: ${f.sales.join(', ')}`, clear: { sales: [] } }] : []),
    ...(f.kols.length ? [{ k: 'kols', text: f.kols.join(', '), clear: { kols: [] } }] : []),
    ...(f.statuses.length ? [{ k: 'statuses', text: `Status akun: ${f.statuses.join(', ')}`, clear: { statuses: [] } }] : []),
    ...(f.buckets.length ? [{ k: 'buckets', text: `Outstanding: ${f.buckets.join(', ')}`, clear: { buckets: [] } }] : []),
    ...(f.from !== M.auditFrom || f.to !== M.auditTo
      ? [{ k: 'date', text: `Open date: ${f.from ? fmtDate(f.from) : '…'} - ${f.to ? fmtDate(f.to) : '…'}`, clear: { from: M.auditFrom, to: M.auditTo } }]
      : []),
    ...(f.checks.length ? [{ k: 'checks', text: `Pengecekan: ${f.checks.join(', ')}`, clear: { checks: [] } }] : []),
    ...(f.mismatchOnly ? [{ k: 'mm', text: 'Mismatch only', clear: { mismatchOnly: false } }] : []),
    ...(f.search.trim() ? [{ k: 'search', text: `Search: "${f.search.trim()}"`, clear: { search: '' } }] : []),
    ...(f.branchLimit ? [{ k: 'bl', text: `Branch limit: ${f.branchLimit}`, clear: { branchLimit: '' } }] : []),
    ...(f.salesLimit ? [{ k: 'sl', text: `Sales limit: ${f.salesLimit}`, clear: { salesLimit: '' } }] : []),
  ];

  const exportExcel = () => {
    const columns: XlsxColumn[] = [
      { header: 'No', width: 6 }, { header: 'Region', width: 22 }, { header: 'City', width: 12 },
      { header: 'Branch_Code', width: 11 }, { header: 'Branch_Name', width: 16 }, { header: 'Sales RCS', width: 18 },
      { header: 'Account_No', width: 22 }, { header: 'Customer_CIF', width: 15 }, { header: 'Customer_Name', width: 20 },
      { header: 'Product_Description', width: 30 }, { header: 'Facility_Purpose', width: 26 }, { header: 'Referal', width: 26 },
      { header: 'Kolektibilitas', width: 9 }, { header: 'Status Akun', width: 14 }, { header: 'Days_Past_Due', width: 9 },
      { header: 'Plafond (IDR)', width: 16, type: 'number' }, { header: 'Outstanding (IDR)', width: 16, type: 'number' },
      { header: 'Open_Date', width: 12, type: 'date' }, { header: type.detailLabel, width: 34 },
      { header: 'Status Pengecekan', width: 16, type: 'input', list: CHECK_STATUS },
      { header: 'Validation (OK / Not OK)', width: 14, type: 'input', list: ['OK', 'Not OK'] },
      { header: 'Auditor note', width: 32, type: 'input' },
    ];
    const data: CellValue[][] = rows.map((a, i) => [
      i + 1, a.region, a.city, a.branchCode, a.branch, a.sales, a.account, a.cif, a.name, a.product, a.purpose,
      a.referal, a.kol, a.status, a.dpd, Math.round(a.plafondJt * 1e6), Math.round(a.osJt * 1e6), a.openDate,
      DETAIL[typeId](a), statusOf(a), '', '',
    ]);
    const info = [
      ['Sample', type.label],
      ['Scope', `${scope} • ${M.period}`],
      ['Filters', chips.length ? chips.map((c) => c.text).join(' | ') : 'None (default open date = audit period)'],
      ['Sample rule', `${type.rule} (rule chosen for the prototype, to be confirmed)`],
      ['Priority when a limit is applied', 'Highest Kol, then largest outstanding (mismatch product vs purpose is not in the source)'],
      ['Accounts', `${rows.length} (${uniq(rows.map((a) => a.branch)).length} branches)`],
      ['Source', `${M.source}; Region and City from ${M.mapping} (not in the dataset, assumption to confirm)`],
      ['Downloaded', new Date().toLocaleString('en-GB')],
      ['Important', 'DUMMY DATA for the dashboard mock-up. All records are synthetic.'],
    ];
    const day = new Date().toISOString().slice(0, 10);
    downloadXlsx(`${type.label} - ${scope} - ${day}.xlsx`, [
      { name: 'Sample', columns, rows: data },
      { name: 'Read_Me', columns: [{ header: '', width: 30, type: 'bold' }, { header: '', width: 100, type: 'wrap' }], rows: info, table: false },
    ]);
  };

  return (
    <section className="rmer-section">
      <div className="rmer-banner">
        <span className="rmer-banner-title">{type.label} - {scope}</span>
        <span className="rmer-banner-period">{M.period}</span>
      </div>

      {/* 1. Filter panel */}
      <div className="sf-panel">
        <div className="sf-head">
          <button type="button" className="sf-collapse" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed}>
            <i aria-hidden>{collapsed ? '▸' : '▾'}</i> Filter{chips.length ? ` (${chips.length} active)` : ''}
          </button>
          <button type="button" className="sf-reset" onClick={() => { setF(EMPTY); }} disabled={!chips.length}>Reset Filter</button>
        </div>

        {!collapsed && (
          <div className="sf-grid">
            <div className="sf-row-label">Lokasi &amp; Orang</div>
            <div className="sf-field">
              <label htmlFor="sf-area">Area</label>
              <select id="sf-area" value={region} onChange={(e) => setRegion(e.target.value)}>
                {regions.map((r) => <option key={r}>{r}</option>)}
              </select>
            </div>
            <MultiSelect id="sf-city" label="City" options={cityOptions} value={f.cities} onChange={(v) => set({ cities: v })} />
            <MultiSelect id="sf-branch" label="Branch Name" options={branchOptions} value={f.branches} onChange={(v) => set({ branches: v })} />
            <MultiSelect id="sf-sales" label="Sales / RCS" options={salesOptions} value={f.sales} onChange={(v) => set({ sales: v })} />

            <div className="sf-row-label">Risiko &amp; Nilai</div>
            <div className="sf-field">
              <label htmlFor="sf-type">Jenis Sample</label>
              <select id="sf-type" value={typeId} onChange={(e) => setTypeId(e.target.value)}>
                {M.types.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </div>
            <MultiSelect id="sf-kol" label="Kolektibilitas" options={KOL_OPTIONS} value={f.kols} onChange={(v) => set({ kols: v })} />
            <MultiSelect id="sf-status" label="Status Akun" options={ACCOUNT_STATUS} value={f.statuses} onChange={(v) => set({ statuses: v })} />
            <MultiSelect id="sf-bucket" label="Bucket Outstanding" options={BUCKETS.map((b) => b.label)} value={f.buckets} onChange={(v) => set({ buckets: v })} />

            <p className="sf-rule">
              Rule for {type.label}: <b>{type.rule}</b> (chosen for the prototype, to confirm). Status Akun in the source: {ACCOUNT_STATUS.join(', ')} only; Restrukturisasi is not in the data.
            </p>

            <div className="sf-row-label">Waktu &amp; Progres</div>
            <div className="sf-field">
              <label htmlFor="sf-from">Open Date</label>
              <div className="sf-dates">
                <input id="sf-from" type="date" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} />
                <span>-</span>
                <input aria-label="Open Date to" type="date" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} />
              </div>
            </div>
            <MultiSelect id="sf-check" label="Status Pengecekan" options={CHECK_STATUS} value={f.checks} onChange={(v) => set({ checks: v })} />
            <div className="sf-field">
              <span className="sf-label">Mismatch</span>
              <label className={'sf-toggle' + (MISMATCH ? '' : ' is-disabled')} title={MISMATCH ? '' : 'Not in data: the source has no product vs purpose mismatch flag'}>
                <input type="checkbox" checked={f.mismatchOnly} disabled={!MISMATCH} onChange={(e) => set({ mismatchOnly: e.target.checked })} />
                <span className="sf-switch" aria-hidden />
                <span>Tampilkan Mismatch Product vs Purpose saja{MISMATCH ? '' : ' (not in data)'}</span>
              </label>
            </div>
            <div className="sf-field">
              <label htmlFor="sf-search">Search</label>
              <input id="sf-search" type="search" placeholder="Account, name, branch ..." value={f.search} onChange={(e) => set({ search: e.target.value })} />
            </div>

            <div className="sf-row-label">Batas Sampel</div>
            <div className="sf-field">
              <label htmlFor="sf-bl">Branch Limit</label>
              <input id="sf-bl" type="text" inputMode="numeric" placeholder="Tanpa batas" value={f.branchLimit}
                onChange={(e) => set({ branchLimit: e.target.value.replace(/\D/g, '') })} />
            </div>
            <div className="sf-field">
              <label htmlFor="sf-sl">Sales Limit</label>
              <input id="sf-sl" type="text" inputMode="numeric" placeholder="Tanpa batas" value={f.salesLimit}
                onChange={(e) => set({ salesLimit: e.target.value.replace(/\D/g, '') })} />
              {M.salesPerAccount && <span className="sf-hint">In the source every Sales RCS has 1 account</span>}
            </div>
            <p className="sf-note">
              Prioritas saat limit diterapkan: akun mismatch didahulukan (belum ada di data), lalu Kol tertinggi, lalu outstanding terbesar.
            </p>
          </div>
        )}

        {chips.length > 0 && (
          <div className="sf-chips">
            {chips.map((c) => (
              <button key={c.k} type="button" className="sf-chip" onClick={() => set(c.clear)} title="Remove this filter">
                {c.text} <span aria-hidden>×</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 2. Summary cards */}
      <div className="sc-cards">
        <div className="sc-card">
          <span className="sc-label">Total akun tersampel</span>
          <b>{sample.length.toLocaleString('id-ID')}</b>
          <em>{branchCount} cabang</em>
        </div>
        <div className="sc-card">
          <span className="sc-label">Total outstanding</span>
          <b>{rpShort(totalOs)}</b>
          <em>akun tersampel</em>
        </div>
        {MISMATCH ? (
          <div className="sc-card is-red">
            <span className="sc-label">Akun mismatch</span>
            <b>{mismatchCount.toLocaleString('id-ID')}</b>
            <em>Product vs purpose</em>
          </div>
        ) : (
          <div className="sc-card is-na" title="The source has no product vs purpose mismatch flag (Product vs Collateral Matrix is empty)">
            <span className="sc-label">Akun mismatch</span>
            <b>Not in data</b>
            <em>No mismatch flag in the source</em>
          </div>
        )}
        <div className="sc-card">
          <span className="sc-label">Progres pengecekan</span>
          <b>{done}/{sample.length} <small>selesai</small></b>
          <span className="sc-track"><span style={{ width: `${progress}%` }} /></span>
          <em>{progress}%{findings ? ` • ${findings} ada temuan` : ''}</em>
        </div>
      </div>

      {/* 3. Account list */}
      <div className="sl-bar">
        <span>
          {rows.length.toLocaleString('id-ID')} akun ditampilkan{rows.length !== sample.length ? ` dari ${sample.length.toLocaleString('id-ID')} sampel` : ''}
          {rows.length > SHOW_MAX ? ` • ${SHOW_MAX} pertama di layar, semua ada di Excel` : ''}
        </span>
        <button type="button" className="rmer-download-btn" onClick={exportExcel} disabled={!rows.length}>
          Download Excel ({rows.length.toLocaleString('id-ID')} akun)
        </button>
      </div>

      <div className="smp-scroll">
        <table className="smp-table">
          <thead>
            <tr>
              <th className="smp-no">No</th>
              <th className="left">Branch / Sales RCS</th>
              <th className="left">Customer / Account No</th>
              <th className="left">Product</th>
              <th>Kol</th>
              <th>Outstanding</th>
              <th>Open Date</th>
              <th className="left">{type.detailLabel}</th>
              <th className="left">Status Pengecekan</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, SHOW_MAX).map((a, i) => {
              const st = statusOf(a);
              return (
                <tr key={a.account}>
                  <td className="smp-no">{i + 1}</td>
                  <td className="left"><span className="sl-name">{a.branch}</span><span className="smp-acc">{a.sales}</span></td>
                  <td className="left"><span className="sl-name">{a.name}</span><span className="smp-acc">{a.account}</span></td>
                  <td className="left sl-detail">{a.product}{a.mismatch && <span className="sl-mm" title={`Purpose: ${a.purpose}`}>Mismatch</span>}</td>
                  <td className={a.kol >= 3 ? 'sl-kol-bad' : ''}>{a.kol}</td>
                  <td>{rpJt(a.osJt)}</td>
                  <td>{fmtDate(a.openDate)}</td>
                  <td className="left sl-detail">{DETAIL[typeId](a)}</td>
                  <td className="left">
                    <select className={`sl-check sl-check-${CHECK_STATUS.indexOf(st)}`} value={st} onChange={(e) => setCheck(a.account, e.target.value)} aria-label={`Status pengecekan ${a.account}`}>
                      {CHECK_STATUS.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={9} className="smp-empty">
                  {inArea.length ? 'Tidak ada akun yang cocok dengan filter. Coba hapus beberapa filter atau klik Reset Filter.' : `No accounts for ${scope} in ${M.source}.`}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="rmer-foot">
        {type.description} Source: {M.source} (dummy data; later SQL). Region and City: {M.mapping} (not in the dataset,
        assumption to confirm). Status Pengecekan is kept in this browser only in the prototype; the Excel download carries it,
        plus Validation and Auditor note columns.
      </p>
    </section>
  );
}
