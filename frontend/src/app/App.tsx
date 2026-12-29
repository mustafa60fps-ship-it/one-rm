import { useCallback, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import type { Go, ScreenId, ScreenProps } from '../types/navigation';
import type { Overview } from '../features/home/types';
import './App.css';
import { KprAudit, KprCollection, PersonalLoanAudit, KPR_TABS } from '../features/mortgage/MortgagePages';
import { PageTabs } from '../components/charts';
import { ErDashboard } from '../features/er/ErDashboard';
import { WealthCreditLineAudit } from '../features/wcl/WclPage';
import { ExportButton, RmBulletin } from '../features/bulletin/Bulletin';
import { ErBreakdown } from '../features/onerm/ErBreakdown';
import { SampleTab } from '../features/onerm/SampleTab';
import { AuditeeProfile } from '../features/onerm/AuditeeProfile';
import { RmSummary } from '../features/onerm/Summary';
import { useApiData } from '../lib/api';
import {
  Page, FilterChips, KpiRow, Panel, HBars, Donut, ActionList, Icon, ApiNotice, COLORS,
} from '../components/ui';
import { modules } from '../features/home/data';
import { ONERM, SAMPLE_META, loadOneRm } from '../features/onerm/data';

/* Screen 1: Main menu */
function MainMenu({ go }: { go: Go }) {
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

/* Screen 2: CA Platform is the ER dashboard (features/er/ErDashboard.tsx) */

/* Screen 3: One RM Analytics
   Every One RM number comes from SQL Server through the API (features/onerm/data.ts).
   Figures the dataset does not have are shown as "Not in data", never typed in. */

const rpB = (b: number) => (b >= 1000 ? `Rp ${(b / 1000).toFixed(2)} T` : `Rp ${b.toFixed(1)} B`);
const rmAreas = () => ['All areas', ...ONERM.regions.map((r) => r.name)];
const rmTotal = () => ({
  name: 'All areas',
  branches: ONERM.regions.reduce((s, r) => s + r.branches, 0),
  accounts: ONERM.regions.reduce((s, r) => s + r.accounts, 0),
  plafondB: ONERM.regions.reduce((s, r) => s + r.plafondB, 0),
  outstandingB: ONERM.regions.reduce((s, r) => s + r.outstandingB, 0),
  issues: ONERM.regions.reduce((s, r) => s + (r.issues || 0), 0),
});
type OneRmRegion = (typeof ONERM.regions)[number];
const rmFigures = (area: string): Omit<OneRmRegion, 'issues'> & { issues: number | null } => (area !== 'All areas' && ONERM.regions.find((r) => r.name === area)) || rmTotal();

function SourceNote() {
  return (
    <p className="onerm-source">
      Source: <b>{ONERM.source}</b> ({ONERM.rows.toLocaleString('en-US')} rows) •
      Position {ONERM.systemDate} (System_Date) • Region and city from the Region and City columns
    </p>
  );
}

// Region comparison bars; the selected area is highlighted, the rest stay muted
function RegionBars({ area, metric, format }: { area: string; metric: 'outstandingB' | 'issues'; format: (v: number) => string }) {
  const items = ONERM.regions
    .map((r) => ({ label: r.name, value: r[metric] || 0 }))
    .sort((a, b) => b.value - a.value);
  return (
    <HBars
      items={items}
      mode="track"
      format={format}
      colorFor={(i) => (area === 'All areas' || i.label === area ? 'red' : 'slate')}
    />
  );
}

function RmRegionCharts({ area }: { area: string }) {
  return (
    <div className="grid-1-1 sum-grid">
      <Panel title="Outstanding by region" subtitle={`Active accounts • ${ONERM.systemDate}`}>
        <RegionBars area={area} metric="outstandingB" format={rpB} />
      </Panel>
      <Panel title="Potential issues by region" subtitle={`From ${ONERM.erWithResults.length} of 10 ERs with results`}>
        <RegionBars area={area} metric="issues" format={(v: number) => v.toLocaleString('en-US')} />
      </Panel>
    </div>
  );
}

// Tabs inside the One RM region page
const RM_TABS = [
  { screen: 'dashboard', label: 'Summary' },
  { screen: 'profile', label: 'Auditee Profile' },
  { screen: 'er', label: 'One RM Analytics Testing' },
  { screen: 'sample', label: 'Sample' },
];

function RmAnalytics({ go, rmArea: area, setRmArea: setArea }: ScreenProps) {
  const f = rmFigures(area);
  const [bulletin, setBulletin] = useState(false);
  const [tab, setTab] = useState('dashboard');
  // Area = a level below the region; only the Auditee Profile can be narrowed to it
  const [pickedArea, setPickedArea] = useState('All areas');
  const areaOptions = [...new Set(
    SAMPLE_META.branches.filter((b) => area === 'All areas' || b.region === area).map((b) => b.area).filter(Boolean),
  )].sort();
  const profileArea = areaOptions.includes(pickedArea) ? pickedArea : 'All areas';
  const shown = tab === 'profile' && profileArea !== 'All areas' ? profileArea : area;

  return (
    <Page
      title="One RM Analytics | Opportunity cockpit"
      subtitle="Relationship-led insights prioritized by value, urgency and likelihood to convert."
      backLabel="Back to region list"
      onBack={() => go('rmRegions')}
    >
      <PageTabs tabs={RM_TABS} active={tab} go={setTab} />
      {tab !== 'sample' && (
        <div className="area-picker">
          <label htmlFor="rm-region">Region</label>
          <select id="rm-region" value={area} onChange={(e) => setArea(e.target.value)}>
            {rmAreas().map((a) => (
              <option key={a} value={a}>{a === 'All areas' ? 'All regions' : a}</option>
            ))}
          </select>
          {tab === 'profile' && (
            <>
              <label htmlFor="rm-area">Area</label>
              <select id="rm-area" value={profileArea} onChange={(e) => setPickedArea(e.target.value)}>
                {['All areas', ...areaOptions].map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </>
          )}
          <span className="area-note">Showing {shown === 'All areas' ? 'all areas' : shown} • {ONERM.systemDate}</span>
          {tab === 'dashboard' && (
            <span className="area-picker-end"><ExportButton onClick={() => setBulletin(true)} /></span>
          )}
        </div>
      )}
      {bulletin && <RmBulletin area={area} onClose={() => setBulletin(false)} />}
      {tab === 'dashboard' ? (
        <>
          <KpiRow
            items={[
              { label: 'Active accounts', value: f.accounts.toLocaleString('en-US'), note: `${f.branches} branches • Status = 1`, color: 'navy' },
              { label: 'Plafond', value: rpB(f.plafondB), note: 'Active accounts', color: 'slate' },
              { label: 'Outstanding', value: rpB(f.outstandingB), note: 'Active accounts', color: 'green' },
              { label: 'Potential issues', value: f.issues == null ? 'Not in data' : f.issues.toLocaleString('en-US'), note: `From ${ONERM.erWithResults.length} of 10 ERs with results`, color: 'red' },
            ]}
          />
          <RmSummary region={area} openTab={setTab} />
          <RmRegionCharts area={area} />
          <SourceNote />
        </>
      ) : tab === 'profile' ? (
        <AuditeeProfile region={area} area={profileArea} />
      ) : tab === 'er' ? (
        <ErBreakdown region={area} />
      ) : (
        <SampleTab region={area} setRegion={setArea} regions={rmAreas()} />
      )}
    </Page>
  );
}

/* Screen 3a: One RM Analytics region list (sortable rows) */

const SORTS: { key: 'plafondB' | 'outstandingB' | 'issues'; label: string }[] = [
  { key: 'plafondB', label: 'Sort by Plafond' },
  { key: 'outstandingB', label: 'Sort by Outstanding' },
  { key: 'issues', label: 'Sort by Potential Issue' },
];

function RmRegionList({ go, setRmArea }: ScreenProps) {
  const [sortKey, setSortKey] = useState<(typeof SORTS)[number]['key']>('plafondB');
  const [desc, setDesc] = useState(true);

  const pickSort = (key: typeof sortKey) => {
    if (key === sortKey) setDesc(!desc);
    else { setSortKey(key); setDesc(true); }
  };

  const val = (r: OneRmRegion) => (r[sortKey] as number | null) ?? -1;
  const rows = [...ONERM.regions].sort((x, y) => (desc ? val(y) - val(x) : val(x) - val(y)));
  const total = rmTotal();
  const open = (area: string) => { setRmArea(area); go('rm'); };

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
      </div>

      <div className="region-table">
        <div className="region-row region-head">
          <span>Region</span>
          <span className={sortKey === 'plafondB' ? 'is-sorted' : ''}>Plafond</span>
          <span className={sortKey === 'outstandingB' ? 'is-sorted' : ''}>Outstanding</span>
          <span className={sortKey === 'issues' ? 'is-sorted' : ''} title={`Accounts flagged by the ${ONERM.erWithResults.length} ERs that have results in the source`}>
            Potential issues
          </span>
          <span />
        </div>

        {rows.map((r) => (
          <button key={r.name} className="region-row region-item" onClick={() => open(r.name)}>
            <span className="region-name">
              {r.name}
              <span className="region-sub">{r.branches} branches • {r.accounts.toLocaleString('en-US')} active accounts</span>
            </span>
            <span className="cell-strong">{rpB(r.plafondB)}</span>
            <span className="cell-strong">{rpB(r.outstandingB)}</span>
            <span className="cell-strong">{r.issues == null ? 'Not in data' : r.issues.toLocaleString('en-US')}</span>
            <span className="row-chevron">›</span>
          </button>
        ))}

        <button className="region-row region-item region-total" onClick={() => open('All areas')}>
          <span className="region-name">All areas</span>
          <span className="cell-strong">{rpB(total.plafondB)}</span>
          <span className="cell-strong">{rpB(total.outstandingB)}</span>
          <span className="cell-strong">{total.issues.toLocaleString('en-US')}</span>
          <span className="row-chevron">›</span>
        </button>
      </div>
      <SourceNote />
      <p className="onerm-source">
        Plafond and Outstanding: active accounts (Status = 1). Potential issues: accounts with an ER result other than PASS;
        only {ONERM.erWithResults.length} of the 10 ERs have results in the source.
      </p>
    </Page>
  );
}

/* Screen 4: Region selection */
function SelectRegion({ go }: ScreenProps) {
  const { data, loading, error, reload } = useApiData<Overview>('/api/v1/consumer-lending/overview/');
  const regions = data?.regions || [];

  return (
    <Page
      title="Select a region"
      subtitle="Choose a portfolio to continue to regional consumer lending analytics."
      backLabel="Back to main menu"
      onBack={() => go('menu')}
    >
      <ApiNotice loading={loading} error={error ?? data?.detail} onRetry={reload} source={data?.source} />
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
function Regional({ go, region }: ScreenProps) {
  const { data, loading, error, reload } = useApiData<Overview>(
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
      <ApiNotice loading={loading} error={error} onRetry={reload} source={data?.source} />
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
function SelectProduct({ go }: ScreenProps) {
  const { data, loading, error, reload } = useApiData<Overview>('/api/v1/consumer-lending/overview/');
  const products = data?.products || [];

  return (
    <Page
      title="Select a product"
      subtitle="Choose a lending product for detailed performance, pipeline and risk analytics."
      backLabel="Back to main menu"
      onBack={() => go('menu')}
    >
      <ApiNotice loading={loading} error={error ?? data?.detail} onRetry={reload} source={data?.source} />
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
              onClick={() => p.target && go(p.target)}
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
function Mortgage({ go, region }: ScreenProps) {
  const { data, loading, error, reload } = useApiData<Overview>(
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
      <ApiNotice loading={loading} error={error} onRetry={reload} source={data?.source} />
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

/* One RM pages wait here until their data has arrived; if it cannot be read, the reason is shown instead */
function OneRmLoader({ go, children }: { go: Go; children: ReactNode }) {
  const [ready, setReady] = useState(Boolean(ONERM));
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    loadOneRm().then(() => setReady(true), (e: Error) => setError(e.message));
  }, []);
  useEffect(() => { if (!ready) load(); }, [ready, load]);

  if (ready) return children;
  return (
    <Page title="One RM Analytics" subtitle="Reads SQL Server through the API" backLabel="Back to main menu" onBack={() => go('menu')}>
      <ApiNotice loading={!error} error={error} onRetry={() => { setError(null); load(); }} />
    </Page>
  );
}

/* Pages without a data source. To connect one: add its endpoint to the API, then delete its line here. */
const NOT_CONNECTED: Partial<Record<ScreenId, { name: string; back: ScreenId }>> = {
  ca: { name: 'CA Platform | ER Dashboard', back: 'menu' },
  plAudit: { name: 'Personal Loan', back: 'products' },
  wclAudit: { name: 'Wealth Credit Line', back: 'products' },
};

function NotConnected({ go, name, back }: { go: Go; name: string; back: ScreenId }) {
  return (
    <Page title={name} subtitle="No data" backLabel={back === 'menu' ? 'Back to main menu' : 'Back to product selection'} onBack={() => go(back)}>
      <Panel title="Not Connected Yet">
        <p>This page has no SQL Server data source yet, so it shows no figures.</p>
      </Panel>
    </Page>
  );
}

const SCREENS: Record<ScreenId, ComponentType<ScreenProps>> = {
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
  const [screen, setScreen] = useState<ScreenId>('menu');
  const [region, setRegion] = useState('Jakarta');
  const [rmArea, setRmArea] = useState('All areas');
  const [kprRegion, setKprRegion] = useState('All regions');

  const go: Go = (next, newRegion) => {
    if (newRegion) setRegion(newRegion);
    setScreen(next);
    window.scrollTo(0, 0);
  };

  const notConnected = NOT_CONNECTED[screen];
  if (notConnected) return <NotConnected go={go} {...notConnected} />;

  const Screen = SCREENS[screen];
  const page = (
    <Screen
      go={go}
      region={region}
      rmArea={rmArea}
      setRmArea={setRmArea}
      kprRegion={kprRegion}
      setKprRegion={setKprRegion}
    />
  );
  return screen === 'rm' || screen === 'rmRegions' ? <OneRmLoader go={go}>{page}</OneRmLoader> : page;
}
