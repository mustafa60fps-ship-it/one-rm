import { useState } from 'react';
import './App.css';
import { KprAudit, KprCollection, PersonalLoanAudit, KPR_TABS } from './auditPages';
import { PageTabs } from './auditComponents';
import { ErDashboard } from './erPage';
import { WealthCreditLineAudit } from './wclPage';
import { RmPerformance } from './rmPerformance';
import { useApiData } from './api';
import {
  Page, FilterChips, KpiRow, Panel, HBars, Donut, ActionList, Icon, ApiNotice, COLORS,
} from './components';
import { modules } from './data';

/* Screen 1: Main menu */
function MainMenu({ go }) {
  return (
    <Page
      title="One workspace. Three analytical views."
      subtitle="Navigate from portfolio monitoring to RM actions and product-level consumer lending insights."
    >
      <div className="section-label">Main menu</div>
      <div className="module-grid">
        {modules.map((m) => (
          <div key={m.id} className="module-card" style={{ borderTopColor: COLORS[m.color] }}>
            <span className="module-icon" style={{ background: COLORS[m.color] }}>
              <Icon name={m.icon} />
            </span>
            <h2>{m.title}</h2>
            <p>{m.desc}</p>
            <button className="primary-btn" style={{ background: COLORS[m.color] }} onClick={() => go(m.target)}>
              Open module
            </button>
          </div>
        ))}
      </div>
    </Page>
  );
}

/* Screen 2: CA Platform is the ER dashboard (src/erPage.js) */

/* Screen 3: One RM Analytics */

const rpFromB = (b) => (b >= 1000 ? `Rp ${(b / 1000).toFixed(2)} T` : `Rp ${Number(b).toFixed(1)} B`);

function buildRmView(d) {
  const f = d.funnel;
  const pct = (part, whole) => (whole ? ((part / whole) * 100).toFixed(1) : '0.0');
  return {
    kpis: [
      { label: 'Qualified opportunities', value: f.qualified.toLocaleString('en-US'), note: `Rp ${d.potentialT.toFixed(2)} T potential`, color: 'navy' },
      { label: 'High-priority clients', value: d.highPriority.toLocaleString('en-US'), note: `Top ${Math.round(pct(d.highPriority, f.qualified))}% by score`, color: 'red' },
      { label: 'Contacted this month', value: Math.round((f.contacted / (f.accepted || 1)) * 100) + '%', note: `+${d.contactedChangePp} pp vs prev`, color: 'green' },
      { label: 'Estimated conversion', value: rpFromB(d.estConversionB), note: `${pct(f.converted, f.qualified)}% weighted rate`, color: 'navy' },
    ],
    funnel: [
      { label: 'Signals detected', value: f.signals, color: 'navy' },
      { label: 'Qualified', value: f.qualified, color: 'slate' },
      { label: 'RM accepted', value: f.accepted, color: 'green' },
      { label: 'Contacted', value: f.contacted, color: 'green' },
      { label: 'Converted', value: f.converted, color: 'red' },
    ],
    actions: [...d.actions]
      .sort((x, y) => y.valueB - x.valueB)
      .map((x) => ({ title: x.title, sub: `${x.clients.toLocaleString('en-US')} clients`, value: rpFromB(x.valueB) })),
  };
}

function RmAnalytics({ go, rmArea: area, setRmArea: setArea }) {
  const { data, loading, error, reload } = useApiData('/api/v1/rm/analytics/');
  const areas = data?.rmAreas || ['All areas'];
  const activeArea = data?.rmAnalytics?.[area] ? area : areas[0];
  const view = data?.rmAnalytics?.[activeArea] ? buildRmView(data.rmAnalytics[activeArea]) : null;

  return (
    <Page
      title="One RM Analytics | Opportunity cockpit"
      subtitle="Relationship-led insights prioritized by value, urgency and likelihood to convert."
      backLabel="Back to region list"
      onBack={() => go('rmRegions')}
    >
      <ApiNotice loading={loading} error={error} onRetry={reload} source={data?.source} sourceMode={data?.sourceMode} />
      {view && (
        <>
          <div className="area-picker">
            <label htmlFor="rm-area">Area</label>
            <select id="rm-area" value={activeArea} onChange={(e) => setArea(e.target.value)}>
              {areas.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
            <span className="area-note">Showing {activeArea === 'All areas' ? 'all areas' : activeArea} • {data.asOf}</span>
          </div>
          <KpiRow items={view.kpis} />
          <div className="grid-2-1">
            <Panel
              title="Opportunity funnel"
              subtitle="From analytical signal to completed RM action | % = conversion from previous stage"
              footer={
                <button
                  className="link-btn panel-link"
                  onClick={() => (activeArea === 'All areas' ? go('regions') : go('regional', activeArea))}
                >
                  Consumer lending view ›
                </button>
              }
            >
              <HBars items={view.funnel} mode="funnel" showConversion />
            </Panel>
            <Panel title="Priority actions" subtitle="Ranked by potential portfolio value">
              <ActionList items={view.actions} />
            </Panel>
          </div>
          <RmPerformance area={activeArea} />
        </>
      )}
    </Page>
  );
}

/* Screen 3a: One RM Analytics region list (sortable rows) */

const SORTS = [
  { key: 'plafondT', label: 'Sort by Plafond' },
  { key: 'outstandingT', label: 'Sort by Outstanding' },
  { key: 'issues', label: 'Sort by Potential Issue' },
];
const LEVEL_TEXT = { high: 'High', med: 'Medium', low: 'Low' };
const rpT = (v) => `Rp ${Number(v).toFixed(2)} T`;

function RmRegionList({ go, setRmArea }) {
  const [sortKey, setSortKey] = useState('plafondT');
  const [desc, setDesc] = useState(true);
  const { data, loading, error, reload } = useApiData('/api/v1/rm/analytics/');

  const pickSort = (key) => {
    if (key === sortKey) setDesc(!desc);
    else { setSortKey(key); setDesc(true); }
  };

  const regionList = data?.rmRegionList || [];
  const rows = [...regionList].sort((x, y) => (desc ? y[sortKey] - x[sortKey] : x[sortKey] - y[sortKey]));
  const sum = (k) => regionList.reduce((s, r) => s + r[k], 0);
  const totals = { plafondT: sum('plafondT'), outstandingT: sum('outstandingT'), issues: sum('issues') };

  const open = (area) => { setRmArea(area); go('rm'); };

  return (
    <Page
      title="One RM Analytics | Select a region"
      subtitle="Sort regions by plafond, outstanding or potential issues, then open a region's opportunity cockpit."
      backLabel="Back to main menu"
      onBack={() => go('menu')}
    >
      <ApiNotice loading={loading} error={error} onRetry={reload} source={data?.source} sourceMode={data?.sourceMode} />
      {rows.length > 0 && (
        <>
          <div className="sort-bar">
            {SORTS.map((s) => (
              <button
                key={s.key}
                className={'sort-btn' + (s.key === sortKey ? ' sort-btn-active' : '')}
                onClick={() => pickSort(s.key)}
              >
                {s.label}
                {s.key === sortKey && <span className="sort-arrow">{desc ? ' ↓' : ' ↑'}</span>}
              </button>
            ))}
            <ul className="legend level-legend">
              <li><span className="swatch level-high" />High issue level</li>
              <li><span className="swatch level-med" />Medium</li>
              <li><span className="swatch level-low" />Low</li>
            </ul>
          </div>

          <div className="region-table">
            <div className="region-row region-head">
              <span>Region</span>
              <span className={sortKey === 'plafondT' ? 'is-sorted' : ''}>Plafond</span>
              <span className={sortKey === 'outstandingT' ? 'is-sorted' : ''}>Outstanding</span>
              <span className={sortKey === 'issues' ? 'is-sorted' : ''}>Potential issues</span>
              <span />
            </div>

            {rows.map((r) => (
              <button key={r.name} className="region-row region-item" onClick={() => open(r.name)}>
                <span className="region-name">{r.name}</span>
                <span className={'level-cell level-' + r.level} title={`${LEVEL_TEXT[r.level]} issue level`}>
                  {rpT(r.plafondT)}
                </span>
                <span className="cell-strong">{rpT(r.outstandingT)}</span>
                <span>
                  <span className="cell-strong">{r.issues.toLocaleString('en-US')}</span>
                  <span className={'badge badge-' + r.level + ' badge-inline'}>{LEVEL_TEXT[r.level]}</span>
                </span>
                <span className="row-chevron">›</span>
              </button>
            ))}

            <button className="region-row region-item region-total" onClick={() => open('All areas')}>
              <span className="region-name">All areas</span>
              <span className="cell-strong">{rpT(totals.plafondT)}</span>
              <span className="cell-strong">{rpT(totals.outstandingT)}</span>
              <span className="cell-strong">{totals.issues.toLocaleString('en-US')}</span>
              <span className="row-chevron">›</span>
            </button>
          </div>
        </>
      )}
    </Page>
  );
}

/* Screen 4: Region selection */
function SelectRegion({ go }) {
  const { data, loading, error, reload } = useApiData('/api/v1/consumer-lending/overview/');
  const regions = data?.regions || [];

  return (
    <Page
      title="Select a region"
      subtitle="Choose a portfolio to continue to regional consumer lending analytics."
      backLabel="Back to main menu"
      onBack={() => go('menu')}
    >
      <ApiNotice loading={loading} error={error} onRetry={reload} source={data?.source} sourceMode={data?.sourceMode} />
      <div className="tile-grid">
        {regions.map((r) => (
          <button key={r.name} className="tile" style={{ borderLeftColor: COLORS[r.color] }} onClick={() => go('regional', r.name)}>
            <span className="tile-title">{r.name}</span>
            <span className="tile-row">
              <span className="tile-value">{r.value}</span>
              <span className="tile-share">{r.share}</span>
            </span>
            <span className="tile-link" style={{ color: COLORS[r.color] }}>Open regional view ›</span>
          </button>
        ))}
      </div>
    </Page>
  );
}

/* Screen 5: Consumer lending regional dashboard */
function Regional({ go, region }) {
  const { data, loading, error, reload } = useApiData(
    `/api/v1/consumer-lending/overview/?region=${encodeURIComponent(region)}`,
  );
  const regional = data?.regional;

  return (
    <Page
      title="Consumer Lending | Regional dashboard"
      subtitle={`${regional?.region || region} • ${data?.asOf || ''} • All branches`}
      backLabel="Change region"
      onBack={() => go('regions')}
    >
      <ApiNotice loading={loading} error={error} onRetry={reload} source={data?.source} sourceMode={data?.sourceMode} />
      {regional && (
        <>
          <FilterChips items={regional.filters} />
          <KpiRow items={regional.kpis} />
          <div className="grid-1-1">
            <Panel title="Product portfolio mix" subtitle="Outstanding balance | Rp trillion">
              <HBars items={regional.products} mode="track" format={(v) => Number(v).toFixed(2)} />
            </Panel>
            <Panel
              title="Branch performance"
              subtitle={`Relative outstanding vs regional branch average (line = ${regional.branchTarget}%) | top branches`}
              footer={<button className="link-btn panel-link" onClick={() => go('products')}>Select product ›</button>}
            >
              <HBars
                items={regional.branches}
                mode="track"
                max={Math.max(120, ...regional.branches.map((b) => b.value + 10))}
                format={(v) => v + '%'}
                target={regional.branchTarget}
                colorFor={(b) => (b.value >= regional.branchTarget ? 'green' : 'orange')}
              />
            </Panel>
          </div>
        </>
      )}
    </Page>
  );
}

/* Screen 6: Product selection */
function SelectProduct({ go }) {
  const { data, loading, error, reload } = useApiData('/api/v1/consumer-lending/overview/');
  const products = data?.products || [];

  return (
    <Page
      title="Select a product"
      subtitle="Choose a lending product for detailed performance, pipeline and risk analytics."
      backLabel="Back to main menu"
      onBack={() => go('menu')}
    >
      <ApiNotice loading={loading} error={error} onRetry={reload} source={data?.source} sourceMode={data?.sourceMode} />
      <div className="module-grid module-grid-4">
        {products.map((p) => (
          <div key={p.name} className={'module-card product-card' + (p.target ? '' : ' is-disabled')} style={{ borderTopColor: COLORS[p.color] }}>
            <span className="module-icon" style={{ background: COLORS[p.color] }}>
              <Icon name={p.icon} />
            </span>
            <h2>{p.name}</h2>
            <div className="product-value">{p.value}</div>
            <div className="product-share">{p.share}</div>
            <div className="product-growth">{p.growth}</div>
            <button
              className="tile-link product-link"
              style={{ color: COLORS[p.color] }}
              disabled={!p.target}
              onClick={() => go(p.target)}
            >
              {p.target ? 'Open dashboard ›' : 'Coming soon'}
            </button>
          </div>
        ))}
      </div>
    </Page>
  );
}

/* Screen 7: Mortgage performance */
function Mortgage({ go, region }) {
  const { data, loading, error, reload } = useApiData(
    `/api/v1/consumer-lending/overview/?region=${encodeURIComponent(region)}`,
  );
  const mortgage = data?.mortgage;

  return (
    <Page
      title="Mortgage | Performance dashboard"
      subtitle={`${data?.regional?.region || region} • ${data?.asOf || ''} • All branches`}
      backLabel="Back to product selection"
      onBack={() => go('products')}
    >
      <PageTabs tabs={KPR_TABS} active="mortgage" go={go} />
      <ApiNotice loading={loading} error={error} onRetry={reload} source={data?.source} sourceMode={data?.sourceMode} />
      {mortgage && (
        <>
          <FilterChips items={mortgage.filters} />
          <KpiRow items={mortgage.kpis} />
          <div className="grid-3">
            <Panel title="Portfolio funnel" subtitle="Facility breakdown | % of previous stage">
              <HBars items={mortgage.funnel} mode="funnel" showConversion />
            </Panel>
            <Panel title="Risk mix" subtitle={mortgage.mixSubtitle || 'Outstanding balance distribution'}>
              <Donut items={mortgage.ltv} centerValue={mortgage.ltvCenter.value} centerLabel={mortgage.ltvCenter.label} />
            </Panel>
            <Panel title="Key actions" subtitle="Priority items for business and risk teams">
              <ActionList items={mortgage.actions} />
            </Panel>
          </div>
        </>
      )}
    </Page>
  );
}

const SCREENS = {
  menu: MainMenu,
  ca: ErDashboard,
  rm: RmAnalytics,
  rmRegions: RmRegionList,
  regions: SelectRegion,
  regional: Regional,
  products: SelectProduct,
  mortgage: Mortgage,
  kprAudit: KprAudit,
  kprCollection: KprCollection,
  plAudit: PersonalLoanAudit,
  wclAudit: WealthCreditLineAudit,
};

export default function App() {
  const [screen, setScreen] = useState('menu');
  const [region, setRegion] = useState('Jakarta');
  const [rmArea, setRmArea] = useState('All areas');
  const [kprRegion, setKprRegion] = useState('All regions');

  const go = (next, newRegion) => {
    if (newRegion) setRegion(newRegion);
    setScreen(next);
    window.scrollTo(0, 0);
  };

  const Screen = SCREENS[screen];
  return (
    <Screen
      go={go}
      region={region}
      rmArea={rmArea}
      setRmArea={setRmArea}
      kprRegion={kprRegion}
      setKprRegion={setKprRegion}
    />
  );
}
