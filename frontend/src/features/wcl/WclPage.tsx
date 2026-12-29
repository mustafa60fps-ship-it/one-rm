// Consumer Lending: Wealth Credit Line audit dashboard.
// Data: /api/v1/wcl/dashboard/. Not connected yet: the API has no such endpoint (see NOT_CONNECTED in app/App.tsx).
import { useState, type ReactNode } from 'react';
import type { Go } from '../../types/navigation';
import { Page, KpiRow, ApiNotice } from '../../components/ui';
import {
  Section, SubPanel, RegionSelect, StackedBar, VBars, TrackBars, DataTable, DonutChart, SplitBar,
} from '../../components/charts';
import { rp, pct, num, heatVsAvg } from '../../lib/format';
import { useApiData } from '../../lib/api';

const KOL_COLORS = ['#8cbf6b', '#e9b949', '#e58e3a', '#d4642f', '#a8322a'];
const ALERT_SHORT: Record<string, string> = {
  ltvTrigger: 'LTV > trigger',
  ltv100: 'LTV > 100%',
  overlimit: 'Overlimit',
  matured: 'Matured',
  collatBefore: 'Collateral before facility',
  collatAction: 'Collateral action passed',
  pastDue: 'Past due',
};

export interface BreakdownRow { name: string; accounts: number; plafondB: number; osB: number }

// No Account + Plafond + Outstanding, used by every breakdown in the manager's structure
function BreakdownTable({ title, rows, label }: { title: string; rows: BreakdownRow[]; label?: string }) {
  return (
      <DataTable
        rows={rows}
        columns={[
          { key: 'name', label: label || title, align: 'left' },
          { key: 'accounts', label: 'No Account', format: num },
          { key: 'plafondB', label: 'Plafond', format: rp },
          { key: 'osB', label: 'Outstanding', format: rp },
        ]}
      />
  );
}

function Breakdown({ title, rows, label, subtitle, footnote }: {
  title: string; rows: BreakdownRow[]; label?: string; subtitle?: ReactNode; footnote?: ReactNode;
}) {
  return (
    <SubPanel title={title} subtitle={subtitle} footnote={footnote}>
      <BreakdownTable title={title} rows={rows} label={label} />
    </SubPanel>
  );
}

// Box title listing what the box contains, e.g. 'Type: Konven or Syariah'
const orList = (rows: { name: string }[]) => {
  const n = rows.map((r) => r.name);
  return n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} or ${n[n.length - 1]}`;
};

const TYPE_COLORS: Record<string, string> = { Konven: '#1f2d3a', Syariah: '#2f5a45' };
const SEGMENT_COLORS: Record<string, string> = { SND: '#9b2a24', PBG: '#c7802f' };
const PRODUCT_COLORS = ['#9b2a24', '#1f2d3a', '#c7802f'];

export function WealthCreditLineAudit({ go }: { go: Go }) {
  const [region, setRegion] = useState('All regions');
  const { data: wclData, loading, error, reload } = useApiData('/api/v1/wcl/dashboard/');
  const v = wclData?.views?.[region];

  if (!v) {
    return (
      <Page
        title="Wealth Credit Line Portfolio: audit dashboard"
        subtitle="Wealth credit line facilities"
        backLabel="Back to product selection"
        onBack={() => go('products')}
      >
        <ApiNotice loading={loading} error={error} onRetry={reload} />
      </Page>
    );
  }

  const s = v.summary;
  const nplHeat = heatVsAvg(s.npl || 0.01);
  const alertHeat = heatVsAvg(s.alertShare || 0.01);
  const unit = v.unitLabel;
  const mg = v.manager;

  return (
    <Page
      title="Wealth Credit Line Portfolio: audit dashboard"
      subtitle={`Wealth credit line facilities${region === 'All regions' ? '' : ' • ' + region} • Source: ${wclData.source}`}
      backLabel="Back to product selection"
      onBack={() => go('products')}
    >
      <RegionSelect
        id="wcl-region"
        value={region}
        options={wclData.regions}
        onChange={setRegion}
        note={`Position: ${wclData.asOf} • Amounts in IDR (foreign-currency facilities converted at the file's rates)`}
      />

      {/* ================= Manager's structure ================= */}
      <Section n={1} title="Booking">
        <p className="panel-sub">All facilities booked ({num(mg.total.accounts)}, incl. inactive): No Account, Plafond (plafond / drawing limit) and Outstanding, in IDR.</p>
        <div className="grid-1-1">
          <SubPanel title={`Type: ${orList(mg.type)}`}>
            <h4 className="mini-title mini-title-top">No Account</h4>
            <SplitBar items={mg.type.map((r: any) => ({ label: r.name, value: r.accounts, color: TYPE_COLORS[r.name] }))} format={num} />
            <BreakdownTable title="Type" label="Type" rows={mg.type} />
          </SubPanel>
          <SubPanel title={`Segment: ${orList(mg.segment)}`} footnote="SND = Preferred (SBU WM), PBG = Private Banking (SBU PB).">
            <h4 className="mini-title mini-title-top">No Account</h4>
            <SplitBar items={mg.segment.map((r: any) => ({ label: r.name, value: r.accounts, color: SEGMENT_COLORS[r.name] }))} format={num} />
            <BreakdownTable title="Segment" label="Segment" rows={mg.segment} />
          </SubPanel>
        </div>
        <SubPanel
          title={`Product: ${orList(mg.product)}`}
          footnote="PRK = Pinjaman Rekening Koran + Pembiayaan Rekening Koran iB; PTK = PTK Annuitas; PT = Pinjaman Tetap on Demand / Berjangka / Angsuran + Pembiayaan Tetap iB + Pembiayaan Angsuran iB."
        >
          <div className="product-split">
            <div>
              <h4 className="mini-title mini-title-top">No Account</h4>
              <DonutChart items={mg.product.map((r: any) => ({ label: r.name, value: r.accounts }))} colors={PRODUCT_COLORS} format={num} showValues />
            </div>
            <BreakdownTable title="Product" label="Product" rows={mg.product} />
          </div>
        </SubPanel>
        <Breakdown
          title={`Plafond Ranging: ${mg.plafondRanging[0].name.split(' - ')[0]} to ${mg.plafondRanging[mg.plafondRanging.length - 1].name}`}
          label="Plafond Ranging"
          rows={mg.plafondRanging}
          footnote={mg.belowRange ? `${mg.belowRange} facilities below 100 Million are not in any range.` : undefined}
        />
      </Section>

      <Section n={2} title="PRK Utilization">
        <Breakdown
          title={`PRK Utilization: ${mg.prkUtilization[0].name.split(' - ')[0]} to ${mg.prkUtilization[mg.prkUtilization.length - 1].name}`}
          label="PRK Utilization"
          rows={mg.prkUtilization}
          subtitle="Rekening koran facilities (PRK) by principal balance / drawing limit"
        />
      </Section>

      <Section n={3} title="Account Booking by Month">
        <div className="grid-1-1">
          <SubPanel title="Plafond (Rp B)">
            <VBars items={mg.bookingByMonth.map((r: any) => ({ label: r.label, value: r.plafondB }))} format={(x) => x.toFixed(0)} />
          </SubPanel>
          <SubPanel title="No Account">
            <VBars items={mg.bookingByMonth.map((r: any) => ({ label: r.label, value: r.accounts }))} format={(x) => num(x)} />
          </SubPanel>
        </div>
        <Breakdown title="Booking month" rows={mg.bookingByMonth} subtitle="Last 12 complete months, by Booking Month" />
      </Section>

      <div className="grid-1-1">
        <Section n={4} title="Currency Type">
          <Breakdown title={`Currency Type: ${orList(mg.currencyType)}`} label="Currency" rows={mg.currencyType} subtitle="Loan currency" />
        </Section>
        <Section n={5} title="Top 10 Branch SND">
          <Breakdown title="Top 10 Branch SND" label="Branch" rows={mg.topBranchSnd} subtitle="SND (Preferred) facilities, ranked by Plafond" />
        </Section>
      </div>

      <Section n={6} title="Total Collateral">
        <SubPanel
          title="Total Collateral"
          subtitle="Collateral type - collateral currency"
          footnote="Collateral currency: Same Currency facilities use the loan currency (from the file). Cross Currency facilities are estimated (foreign-currency loan = IDR collateral, IDR loan = USD collateral), because the file has no collateral-currency column. Rows marked extra are combinations in the file that are not on the list."
        >
          <DataTable
            rows={mg.totalCollateral}
            columns={[
              { key: 'name', label: 'Collateral', align: 'left', format: (x, r) => (r.extra ? <span>{x} <span className="row-tag">extra</span></span> : x) },
              { key: 'accounts', label: 'No Account', format: (x, r) => (r.inData ? num(x) : 'Not in data') },
              { key: 'collateralB', label: 'Total Collateral', format: (x, r) => (r.inData ? rp(x) : '-') },
              { key: 'plafondB', label: 'Plafond', format: (x, r) => (r.inData ? rp(x) : '-') },
              { key: 'osB', label: 'Outstanding', format: (x, r) => (r.inData ? rp(x) : '-') },
              {
                key: 'estimated',
                label: 'Estimated currency',
                format: (x, r) => (!r.inData ? '-' : x ? `${x} of ${r.accounts}` : 'None'),
                heat: (x, r) => (r.inData && x ? 'warn' : null),
              },
            ]}
          />
        </SubPanel>
      </Section>

      <div className="grid-1-1">
        <Section n={7} title="Account by Currency Tagging">
          <Breakdown title={`Currency Tagging: ${orList(mg.tagging)}`} label="Tagging" rows={mg.tagging} subtitle="Cross Currency: collateral currency differs from the loan currency" />
        </Section>
        <Section n={8} title="Kolektibilitas">
          <Breakdown title={`Kolektibilitas: ${orList(mg.kol)}`} label="Kolektibilitas" rows={mg.kol} />
        </Section>
      </div>

      <h2 className="part-title">Audit alerts and portfolio quality</h2>

      <Section n={9} title="Portfolio summary">
        <KpiRow
          items={[
            { label: 'Outstanding', value: rp(s.osB), note: `Limit ${rp(s.limitB)} • ${pct(s.utilization, 0)} utilized`, color: 'red' },
            { label: 'Active facilities', value: num(s.facilities), note: `${num(s.customers)} customers • ${s.inactive} inactive`, color: 'navy' },
            { label: 'NPL', value: pct(s.npl, 2), note: 'Kol 3-5, % of outstanding', color: 'orange' },
            { label: 'Average interest rate', value: pct(s.rate, 2), note: 'Weighted by outstanding', color: 'navy' },
            { label: 'Average LTV', value: pct(s.ltv, 1), note: `Collateral value ${rp(s.collateralB)}`, color: 'green' },
            { label: 'Facilities with alerts', value: num(s.alertFacilities), note: `${pct(s.alertShare)} of active • ${rp(s.alertOsB)}`, color: 'red' },
          ]}
        />
        <SubPanel title="New facilities last 12 months (Rp B)" subtitle="Limit booked per booking month">
          <VBars items={v.bookings.monthly} format={(x) => x.toFixed(0)} />
          <p className="insight">
            YTD to {v.bookings.ytdLabel}: <strong>{rp(v.bookings.ytdB)}</strong> ({num(v.bookings.ytdCount)} facilities) vs{' '}
            <strong>{rp(v.bookings.ytdLastYearB)}</strong> ({num(v.bookings.ytdLastYearCount)}) to {v.bookings.ytdLastYearLabel}
            {v.bookings.ytdYoy != null && <> ({v.bookings.ytdYoy >= 0 ? '+' : ''}{pct(v.bookings.ytdYoy)} YoY)</>}
          </p>
        </SubPanel>
      </Section>

      <Section n={10} title="Alert summary">
        <p className="panel-sub">
          Active facilities that break each check. One facility can appear in more than one alert.
        </p>
        <div className="wcl-alerts">
          {v.alerts.map((a: any) => (
            <div key={a.key} className={'wcl-alert' + (a.facilities ? '' : ' wcl-alert-zero')}>
              <div className="wcl-alert-count">{num(a.facilities)}</div>
              <div className="wcl-alert-label">{a.label}</div>
              <div className="wcl-alert-os">{rp(a.osB)} outstanding</div>
              <div className="wcl-alert-rule">{a.rule}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section n={11} title="Collateral and LTV">
        <div>
          <SubPanel title="By collateral type">
            <DataTable
              rows={v.collateral}
              columns={[
                { key: 'name', label: 'Collateral type', align: 'left' },
                { key: 'facilities', label: 'Facilities', format: num },
                { key: 'osB', label: 'Outstanding', format: rp },
                { key: 'collateralB', label: 'Collateral value', format: rp },
                { key: 'ltv', label: 'Average LTV', format: (x) => pct(x, 1), heat: heatVsAvg(s.ltv) },
                { key: 'trigger', label: 'Top Up Trigger', format: (x) => pct(x, 0) },
                { key: 'aboveTrigger', label: 'Above trigger', format: num, heat: (x) => (x > 0 ? 'bad' : 'good') },
                { key: 'mtmBelowPar', label: 'MTM below 100%', format: (x) => pct(x, 0) },
              ]}
            />
            <p className="sub-footnote">MTM below 100%: share of facilities whose collateral market price is under nominal.</p>
          </SubPanel>
          <SubPanel title="LTV distribution" subtitle="Active facilities per LTV band">
            <TrackBars
              items={v.ltvBands.map((b: any) => ({ ...b, color: b.label === '> 100%' || b.label === '90-100%' ? 'red' : 'slate' }))}
              format={(x) => num(x)}
            />
          </SubPanel>
        </div>
      </Section>

      <Section n={12} title="Maturity">
        <div>
          <SubPanel title="Facility maturity" subtitle={`Active facilities, measured against ${wclData.asOf}`}>
            <DataTable
              keyField="label"
              rows={v.maturity}
              columns={[
                { key: 'label', label: 'Maturity', align: 'left' },
                { key: 'value', label: 'Facilities', format: num, heat: (x, r) => (r.label === 'Matured' && x > 0 ? 'bad' : r.label === 'Mature in <= 30 days' && x > 0 ? 'warn' : null) },
                { key: 'osB', label: 'Outstanding', format: rp },
              ]}
            />
          </SubPanel>
        </div>
      </Section>

      <Section n={13} title="Asset quality and product">
        <SubPanel title="Collectibility distribution (% outstanding)">
          <StackedBar segments={v.kol.map((k: any, i: number) => ({ ...k, color: KOL_COLORS[i] }))} />
        </SubPanel>
        <DataTable
          rows={v.products}
          columns={[
            { key: 'name', label: 'Product', align: 'left' },
            { key: 'type', label: 'Type', align: 'left' },
            { key: 'facilities', label: 'Facilities', format: num },
            { key: 'osB', label: 'Outstanding', format: rp },
            { key: 'share', label: 'Share', format: (x) => pct(x, 0) },
            { key: 'rate', label: 'Average rate', format: (x) => pct(x, 2) },
            { key: 'utilization', label: 'Utilization', format: (x) => pct(x, 0) },
            { key: 'npl', label: 'NPL', format: (x) => pct(x, 2), heat: nplHeat },
            { key: 'alertShare', label: 'With alerts', format: (x, r) => `${r.alerts} (${pct(x, 0)})`, heat: alertHeat },
          ]}
        />
      </Section>

      <Section n={14} title="Segment and branch category">
        <div className="grid-1-1">
          <DataTable
            rows={v.segments}
            columns={[
              { key: 'name', label: 'Segment', align: 'left' },
              { key: 'facilities', label: 'Facilities', format: num },
              { key: 'osB', label: 'Outstanding', format: rp },
              { key: 'avgLimitB', label: 'Average limit', format: rp },
              { key: 'npl', label: 'NPL', format: (x) => pct(x, 2), heat: nplHeat },
              { key: 'alertShare', label: 'With alerts', format: (x, r) => `${r.alerts} (${pct(x, 0)})`, heat: alertHeat },
            ]}
          />
          <DataTable
            rows={v.branchCategory}
            columns={[
              { key: 'name', label: 'Branch category', align: 'left' },
              { key: 'facilities', label: 'Facilities', format: num },
              { key: 'osB', label: 'Outstanding', format: rp },
              { key: 'npl', label: 'NPL', format: (x) => pct(x, 2), heat: nplHeat },
              { key: 'alertShare', label: 'With alerts', format: (x, r) => `${r.alerts} (${pct(x, 0)})`, heat: alertHeat },
            ]}
          />
        </div>
      </Section>

      <Section n={15} title={unit === 'Region' ? 'Region and branch' : `Branches in ${region}`}>
        <div className="wrap-head">
        <DataTable
          rows={v.units}
          columns={[
            { key: 'name', label: unit, align: 'left' },
            { key: 'facilities', label: 'Facilities', format: num },
            { key: 'osB', label: 'Outstanding', format: rp },
            { key: 'npl', label: 'NPL', format: (x) => pct(x, 2), heat: nplHeat },
            ...wclData.alertDefs.map((a: any) => ({ key: a.key, label: ALERT_SHORT[a.key], format: num })),
            { key: 'alertShare', label: 'With alerts', format: (x, r) => `${r.alerts} (${pct(x, 0)})`, heat: alertHeat },
            ...(unit === 'Region'
              ? [{ key: 'worstBranch', label: 'Branch with most alerts', format: (x: any, r: any) => `${x} (${r.worstAlerts})` }]
              : []),
          ]}
        />
        </div>
        <p className="sub-footnote">
          Branches mapped to the 6 CA Platform regions by city; Syariah facilities count under Syariah only. The file&apos;s own
          Mapping Area is not used.
        </p>
      </Section>
    </Page>
  );
}
