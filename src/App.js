import { useState } from 'react';
import './App.css';
import { KprAudit, KprCollection, PersonalLoanAudit, KPR_TABS } from './auditPages';
import { PageTabs } from './auditComponents';
import {
  Page, FilterChips, KpiRow, Panel, HBars, LineChart, Donut, ActionList, Icon, COLORS,
} from './components';
import {
  modules, caPlatform, rmAnalytics, rmAreas, rmRegionList, regions, regional, products, mortgage,
} from './data';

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

/* Screen 2: CA Platform executive view */
function CaPlatform({ go }) {
  return (
    <Page
      title="CA Platform | Executive portfolio view"
      subtitle="As of Oct 2026 • All regions • Consumer and SME"
      backLabel="Back to main menu"
      onBack={() => go('menu')}
    >
      <FilterChips items={caPlatform.filters} />
      <KpiRow items={caPlatform.kpis} />
      <div className="grid-2-1">
        <Panel title="Portfolio trend" subtitle="Outstanding balance | last 12 months | Rp T">
          <LineChart points={caPlatform.trend} />
        </Panel>
        <Panel title="Priority alerts" subtitle="Top exceptions requiring attention">
          <ul className="alerts">
            {caPlatform.alerts.map((a) => (
              <li key={a.label}>
                <span>{a.label}</span>
                <span className="alert-count">{a.count}</span>
                <span className={'badge badge-' + a.level.toLowerCase()}>{a.level}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </Page>
  );
}

/* Screen 3: One RM Analytics */

// Formats a value in Rp billion as "Rp 410 B" or "Rp 1.28 T".
const rpFromB = (b) => (b >= 1000 ? `Rp ${(b / 1000).toFixed(2)} T` : `Rp ${b} B`);

// Turns one area's raw figures (from data.js) into what the screen shows.
function buildRmView(d) {
  const f = d.funnel;
  const pct = (part, whole) => ((part / whole) * 100).toFixed(1);
  return {
    kpis: [
      { label: 'Qualified opportunities', value: f.qualified.toLocaleString('en-US'), note: `Rp ${d.potentialT.toFixed(1)} T potential`, color: 'navy' },
      { label: 'High-priority clients', value: d.highPriority.toLocaleString('en-US'), note: `Top ${Math.round(pct(d.highPriority, f.qualified))}% by score`, color: 'red' },
      { label: 'Contacted this month', value: Math.round((f.contacted / f.accepted) * 100) + '%', note: `+${d.contactedChangePp} pp vs Sep`, color: 'green' },
      { label: 'Estimated conversion', value: rpFromB(d.estConversionB), note: `${pct(f.converted, f.qualified)}% weighted rate`, color: 'navy' },
    ],
    funnel: [
      { label: 'Signals detected', value: f.signals, color: 'navy' },
      { label: 'Qualified', value: f.qualified, color: 'slate' },
      { label: 'RM accepted', value: f.accepted, color: 'green' },
      { label: 'Contacted', value: f.contacted, color: 'green' },
      { label: 'Converted', value: f.converted, color: 'red' },
    ],
    // Highest value first, so the ranking reflects the selected area
    actions: [...d.actions]
      .sort((x, y) => y.valueB - x.valueB)
      .map((x) => ({ title: x.title, sub: `${x.clients} clients`, value: rpFromB(x.valueB) })),
  };
}

function RmAnalytics({ go, rmArea: area, setRmArea: setArea }) {
  const view = buildRmView(rmAnalytics[area]);

  return (
    <Page
      title="One RM Analytics | Opportunity cockpit"
      subtitle="Relationship-led insights prioritized by value, urgency and likelihood to convert."
      backLabel="Back to region list"
      onBack={() => go('rmRegions')}
    >
      <div className="area-picker">
        <label htmlFor="rm-area">Area</label>
        <select id="rm-area" value={area} onChange={(e) => setArea(e.target.value)}>
          {rmAreas.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
        <span className="area-note">Showing {area === 'All areas' ? 'all areas' : area} • Oct 2026</span>
      </div>
      <KpiRow items={view.kpis} />
      <div className="grid-2-1">
        <Panel title="Opportunity funnel" subtitle="From analytical signal to completed RM action | % = conversion from previous stage">
          <HBars items={view.funnel} mode="funnel" showConversion />
        </Panel>
        <Panel
          title="Top RM actions"
          subtitle="Recommended next-best actions"
          footer={
            <button
              className="link-btn panel-link"
              onClick={() => (area === 'All areas' ? go('regions') : go('regional', area))}
            >
              Consumer lending view ›
            </button>
          }
        >
          <ActionList items={view.actions} />
        </Panel>
      </div>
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
const rpT = (v) => `Rp ${v.toFixed(1)} T`;

function RmRegionList({ go, setRmArea }) {
  const [sortKey, setSortKey] = useState('plafondT');
  const [desc, setDesc] = useState(true);

  // Clicking the active sort again flips the order
  const pickSort = (key) => {
    if (key === sortKey) setDesc(!desc);
    else { setSortKey(key); setDesc(true); }
  };

  const rows = [...rmRegionList].sort((x, y) => (desc ? y[sortKey] - x[sortKey] : x[sortKey] - y[sortKey]));
  const sum = (k) => rmRegionList.reduce((s, r) => s + r[k], 0);
  const totals = { plafondT: sum('plafondT'), outstandingT: sum('outstandingT'), issues: sum('issues'), atRiskT: sum('atRiskT') };

  const open = (area) => { setRmArea(area); go('rm'); };

  return (
    <Page
      title="One RM Analytics | Select a region"
      subtitle="Sort regions by plafond, outstanding or potential issues, then open a region's opportunity cockpit."
      backLabel="Back to main menu"
      onBack={() => go('menu')}
    >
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
          <span>Utilisation</span>
          <span className={sortKey === 'issues' ? 'is-sorted' : ''}>Potential issues</span>
          <span>Value at risk</span>
          <span />
        </div>

        {rows.map((r) => (
          <button key={r.name} className="region-row region-item" onClick={() => open(r.name)}>
            <span className="region-name">{r.name}</span>
            <span className={'level-cell level-' + r.level} title={`${LEVEL_TEXT[r.level]} issue level`}>
              {rpT(r.plafondT)}
            </span>
            <span className="cell-strong">{rpT(r.outstandingT)}</span>
            <span>{Math.round((r.outstandingT / r.plafondT) * 100)}%</span>
            <span>
              <span className="cell-strong">{r.issues}</span>
              <span className={'badge badge-' + r.level + ' badge-inline'}>{LEVEL_TEXT[r.level]}</span>
            </span>
            <span>{rpT(r.atRiskT)}</span>
            <span className="row-chevron">›</span>
          </button>
        ))}

        <button className="region-row region-item region-total" onClick={() => open('All areas')}>
          <span className="region-name">All areas</span>
          <span className="cell-strong">{rpT(totals.plafondT)}</span>
          <span className="cell-strong">{rpT(totals.outstandingT)}</span>
          <span>{Math.round((totals.outstandingT / totals.plafondT) * 100)}%</span>
          <span className="cell-strong">{totals.issues.toLocaleString('en-US')}</span>
          <span>{rpT(totals.atRiskT)}</span>
          <span className="row-chevron">›</span>
        </button>
      </div>
    </Page>
  );
}

/* Screen 4: Region selection */
function SelectRegion({ go }) {
  return (
    <Page
      title="Select a region"
      subtitle="Choose a portfolio to continue to regional consumer lending analytics."
      backLabel="Back to main menu"
      onBack={() => go('menu')}
    >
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
  return (
    <Page
      title="Consumer Lending | Regional dashboard"
      subtitle={`${region} • Oct 2026 • All branches`}
      backLabel="Change region"
      onBack={() => go('regions')}
    >
      <FilterChips items={regional.filters} />
      <KpiRow items={regional.kpis} />
      <div className="grid-1-1">
        <Panel title="Product portfolio mix" subtitle="Outstanding balance | Rp trillion">
          <HBars items={regional.products} mode="track" max={25} format={(v) => v.toFixed(1)} />
        </Panel>
        <Panel
          title="Branch performance"
          subtitle={`New bookings vs target (line = ${regional.branchTarget}%) | top 5 branches`}
          footer={<button className="link-btn panel-link" onClick={() => go('products')}>Select product ›</button>}
        >
          <HBars
            items={regional.branches}
            mode="track"
            max={120}
            format={(v) => v + '%'}
            target={regional.branchTarget}
            colorFor={(b) => (b.value >= regional.branchTarget ? 'green' : 'orange')}
          />
        </Panel>
      </div>
    </Page>
  );
}

/* Screen 6: Product selection */
function SelectProduct({ go }) {
  return (
    <Page
      title="Select a product"
      subtitle="Choose a lending product for detailed performance, pipeline and risk analytics."
      backLabel="Back to main menu"
      onBack={() => go('menu')}
    >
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
  return (
    <Page
      title="Mortgage | Performance dashboard"
      subtitle={`${region} • Oct 2026 • All branches`}
      backLabel="Back to product selection"
      onBack={() => go('products')}
    >
      <PageTabs tabs={KPR_TABS} active="mortgage" go={go} />
      <FilterChips items={mortgage.filters} />
      <KpiRow items={mortgage.kpis} />
      <div className="grid-3">
        <Panel title="Application funnel" subtitle="Volume and conversion through credit stages | % of previous stage">
          <HBars items={mortgage.funnel} mode="funnel" showConversion />
        </Panel>
        <Panel title="Risk mix" subtitle="Outstanding balance by LTV band">
          <Donut items={mortgage.ltv} centerValue={mortgage.ltvCenter.value} centerLabel={mortgage.ltvCenter.label} />
        </Panel>
        <Panel title="Key actions" subtitle="Priority items for business and risk teams">
          <ActionList items={mortgage.actions} />
        </Panel>
      </div>
    </Page>
  );
}

const SCREENS = {
  menu: MainMenu,
  ca: CaPlatform,
  rm: RmAnalytics,
  rmRegions: RmRegionList,
  regions: SelectRegion,
  regional: Regional,
  products: SelectProduct,
  mortgage: Mortgage,
  kprAudit: KprAudit,
  kprCollection: KprCollection,
  plAudit: PersonalLoanAudit,
};

export default function App() {
  const [screen, setScreen] = useState('menu');
  const [region, setRegion] = useState('Jakarta');
  // Area shown in the One RM Analytics cockpit (set by the region list or the dropdown)
  const [rmArea, setRmArea] = useState('All areas');
  // Region shown on the KPR audit and collection pages
  const [kprRegion, setKprRegion] = useState('All regions');

  const go = (next, newRegion) => {
    if (newRegion) setRegion(newRegion);
    setScreen(next);
    window.scrollTo(0, 0);
  };

  const Screen = SCREENS[screen];
  return <Screen
      go={go}
      region={region}
      rmArea={rmArea}
      setRmArea={setRmArea}
      kprRegion={kprRegion}
      setKprRegion={setKprRegion}
    />;
}
