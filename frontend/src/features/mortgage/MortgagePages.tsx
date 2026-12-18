// Consumer Lending audit pages: KPR audit, KPR collection monitoring, Personal Loan audit.
import { useState } from 'react';
import type { Go, ScreenId, ScreenProps } from '../../types/navigation';
import type { Heat } from '../../lib/format';
import { Page, KpiRow, ApiNotice, COLORS } from '../../components/ui';
import {
  Section, SubPanel, SampleTag, PageTabs, RegionSelect, StackedBar, VBars, TrackBars, DataTable, RollMatrix,
} from '../../components/charts';
import { rp, pct, num, heatVsAvg } from '../../lib/format';
import { useApiData } from '../../lib/api';
import { kprSample, plSample } from './data/sampleData';
import { ExportButton, MortgageBulletin } from '../bulletin/Bulletin';

// Values in reference units: 'OS (Rp T)' columns show trillions, 'Rp B' shows billions
const osT = (b: number) => (b / 1000).toFixed(2);
const BUCKET_LABEL: Record<string, string> = { '>90': '> 90 (NPL)' };
const segLabel = (l: string) => l.replace('Channel: ', 'Channel ');

const yoyText = (v: number | null) => (v == null ? 'New' : `${v >= 0 ? '+' : ''}${pct(v, 1)}`);
const yoyHeat = (v: number | null): Heat | null => (v == null ? null : v >= 0 ? 'good' : 'bad');

const KOL_COLORS = ['#8cbf6b', '#e9b949', '#e58e3a', '#d4642f', '#a8322a'];
const BUCKET_COLORS: Record<string, string> = { Current: '#8cbf6b', '1-30': '#e9b949', '31-60': '#e58e3a', '61-90': '#d4642f', '>90': '#a8322a' };

export const KPR_TABS: { screen: ScreenId; label: string }[] = [
  { screen: 'kprAudit', label: 'Audit dashboard' },
  { screen: 'kprCollection', label: 'Collection monitoring' },
  { screen: 'mortgage', label: 'Performance (slide view)' },
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function KprHeader({ go, active, kprData, kprRegion, setKprRegion }: Pick<ScreenProps, 'go' | 'kprRegion' | 'setKprRegion'> & { active: ScreenId; kprData: any }) {
  const [bulletin, setBulletin] = useState(false);
  return (
    <>
      <PageTabs tabs={KPR_TABS} active={active} go={go} />
      <div className="export-row">
        <RegionSelect
          id="kpr-region"
          value={kprRegion}
          options={kprData.regions}
          onChange={setKprRegion}
          note={`Position: ${kprData.asOf} • Open accounts only (active + restructured)`}
        />
        <ExportButton onClick={() => setBulletin(true)} />
      </div>
      {bulletin && <MortgageBulletin kprRegion={kprRegion} onClose={() => setBulletin(false)} />}
    </>
  );
}

/* ================= KPR audit dashboard ================= */

export function KprAudit({ go, kprRegion, setKprRegion }: ScreenProps) {
  const { data: kprData, loading, error, reload } = useApiData('/api/v1/kpr/dashboard/');
  const activeRegion = kprData?.views?.[kprRegion] ? kprRegion : 'All regions';
  const v = kprData?.views?.[activeRegion];

  if (!v) {
    return (
      <Page
        title="KPR Portfolio: audit dashboard"
        subtitle="Mortgage portfolio"
        backLabel="Back to product selection"
        onBack={() => go('products')}
      >
        <PageTabs tabs={KPR_TABS} active="kprAudit" go={go} />
        <ApiNotice loading={loading} error={error} onRetry={reload} />
      </Page>
    );
  }

  const a = v.audit;
  const s = a.summary;
  const nplHeat = heatVsAvg(s.npl || 0.01);
  const unitLabel = v.unitLabel;

  const channelsByNpl = [...a.channels].sort((x, y) => y.npl - x.npl);

  return (
    <Page
      title="KPR Portfolio: audit dashboard"
      subtitle={`Mortgage portfolio${activeRegion === 'All regions' ? '' : ' • ' + activeRegion} • Source: ${kprData.source}`}
      backLabel="Back to product selection"
      onBack={() => go('products')}
    >
      <KprHeader go={go} active="kprAudit" kprData={kprData} kprRegion={activeRegion} setKprRegion={setKprRegion} />
      <ApiNotice source={kprData.source} sourceMode={kprData.sourceMode} />

      <Section n={1} title="Portfolio summary">
        <KpiRow
          items={[
            { label: 'Outstanding', value: rp(s.osB), note: `Plafond ${rp(s.plafonB)}`, color: 'red' },
            { label: 'Number of debtors', value: num(s.debtors), note: `${num(s.accounts)} open accounts`, color: 'navy' },
            { label: 'NPL gross', value: pct(s.npl, 2), note: v.meta?.nplRule || 'Kol 4-5, % of outstanding', color: 'orange' },
            { label: 'Average interest rate', value: pct(s.rate, 2), note: 'Weighted by outstanding', color: 'navy' },
            { label: 'Average LTV', value: s.ltv == null ? 'N/A' : pct(s.ltv, 0), note: s.ltv == null ? 'Not in current dataset' : 'Weighted by outstanding', color: 'green' },
            { label: 'Early repayment', value: pct(a.sales.earlyPayoff), note: 'Closed before maturity, all accounts', color: 'green' },
          ]}
        />
        <SubPanel title="New bookings last 12 months (Rp B)" subtitle="Plafond booked per month">
          <VBars
            items={a.sales.monthly.map((m: any) => ({ label: m.label, value: m.valueB }))}
            format={(x) => x.toFixed(0)}
          />
          <p className="insight">
            YTD to {a.sales.ytdLabel}: <strong>{rp(a.sales.ytdB)}</strong> vs <strong>{rp(a.sales.ytdLastYearB)}</strong> to{' '}
            {a.sales.ytdLastYearLabel} ({yoyText(a.sales.ytdYoy)} YoY)
          </p>
        </SubPanel>
      </Section>

      <Section n={2} title="Asset quality: NPL, DPD, AQT">
        <div className="grid-1-1">
          <SubPanel title="Collectibility distribution (% outstanding)">
            <StackedBar segments={a.kol.map((k: any, i: number) => ({ ...k, color: KOL_COLORS[i] }))} />
            <h4 className="mini-title">NPL gross trend per origination vintage</h4>
            <TrackBars
              items={a.vintage}
              format={(x) => pct(x, 2)}
              colorFor={(x) => (x.value >= s.npl * 1.15 ? 'red' : 'slate')}
            />
          </SubPanel>
          <SubPanel
            title="Migration matrix (roll rate) this month, % accounts"
            sample
            footnote="Red cell: roll rate exceeds the risk appetite threshold."
          >
            <RollMatrix cols={kprSample.rollMatrix.cols} rows={kprSample.rollMatrix.rows} />
          </SubPanel>
        </div>
      </Section>

      <Section n={3} title="Product">
        <DataTable
          rows={a.products}
          columns={[
            { key: 'name', label: 'Product', align: 'left' },
            { key: 'osB', label: 'OS (Rp T)', format: osT },
            { key: 'share', label: 'Share', format: (x) => pct(x, 0) },
            { key: 'npl', label: 'NPL', format: (x) => pct(x, 2), heat: nplHeat },
            { key: 'rate', label: 'Interest rate', format: (x) => pct(x, 2) },
            { key: 'tenor', label: 'Average tenor', format: (x) => `${x} yrs` },
          ]}
        />
      </Section>

      <Section n={4} title={`${unitLabel} and ${v.worstLabel.toLowerCase()}`}>
        <DataTable
          rows={a.units}
          columns={[
            { key: 'name', label: unitLabel, align: 'left' },
            { key: 'osB', label: 'OS (Rp T)', format: osT },
            { key: 'accounts', label: 'Accounts', format: num },
            { key: 'npl', label: 'NPL', format: (x) => pct(x, 2), heat: nplHeat },
            { key: 'dpd30', label: 'DPD 30+', format: (x) => pct(x, 1) },
            { key: 'kol2', label: 'Kol 2', format: (x) => pct(x, 1) },
            { key: 'worstName', label: `${v.worstLabel} with highest NPL`, format: (x, r) => `${x} ${pct(r.worstValue, 1)}` },
          ]}
        />
      </Section>

      <div className="grid-1-1">
        <Section n={5} title="Property: primary vs secondary">
          <TrackBars
            items={a.property.map((p: any) => ({ label: p.name, value: p.share, color: p.name === 'Primary' ? 'green' : 'orange' }))}
            max={100}
            format={(x) => pct(x, 0)}
          />
          <DataTable
            rows={a.property}
            columns={[
              { key: 'name', label: '', align: 'left' },
              { key: 'npl', label: 'NPL', format: (x) => pct(x, 2), heat: nplHeat },
              { key: 'ltv', label: 'LTV', format: (x) => (x == null ? 'N/A' : pct(x, 0)) },
              { key: 'rate', label: 'Interest', format: (x) => pct(x, 2) },
            ]}
          />
        </Section>
        <Section n={6} title="Channel">
          <TrackBars
            items={a.channels.map((c: any) => ({ label: c.name, value: c.share, color: 'slate' }))}
            max={Math.max(1, ...a.channels.map((c: any) => c.share)) * 1.3}
            format={(x) => pct(x, 0)}
          />
          {channelsByNpl.length > 0 && (
            <p className="insight">
              Highest NPL: <strong>{channelsByNpl[0].name} {pct(channelsByNpl[0].npl, 2)}</strong>. Lowest:{' '}
              <strong>{channelsByNpl[channelsByNpl.length - 1].name} {pct(channelsByNpl[channelsByNpl.length - 1].npl, 2)}</strong>.
            </p>
          )}
        </Section>
      </div>

      <Section n={7} title="Sales performance">
        <KpiRow
          items={[
            { label: 'Booking YTD', value: rp(a.sales.ytdB), note: `${yoyText(a.sales.ytdYoy)} YoY • ${num(a.sales.ytdAccounts)} new accounts`, color: 'red' },
            { label: `Booking ${a.sales.lastMonthLabel}`, value: rp(a.sales.lastMonthB), note: `${a.sales.momPct >= 0 ? '+' : ''}${pct(a.sales.momPct, 0)} MoM • ${yoyText(a.sales.lastMonthYoy)} YoY`, color: 'navy' },
            { label: 'Early arrears, new bookings', value: pct(a.sales.earlyArrears), note: 'YTD bookings now DPD 1+', color: 'orange' },
            { label: 'Price exception', value: a.sales.exception == null ? 'N/A' : pct(a.sales.exception), note: a.sales.exception == null ? 'Pricing grid not in dataset' : 'YTD bookings priced under the grid', color: 'orange' },
          ]}
        />
        <div className="grid-1-1">
          <SubPanel title={`Booking by ${unitLabel.toLowerCase()} (YTD)`} subtitle="Approval rate, process time and targets are not in the extract">
            <DataTable
              rows={a.sales.byUnit}
              columns={[
                { key: 'name', label: unitLabel, align: 'left' },
                { key: 'bookingB', label: 'Booking (Rp T)', format: osT },
                { key: 'yoy', label: 'YoY', format: yoyText, heat: yoyHeat },
                { key: 'accounts', label: 'Accounts', format: num },
                { key: 'arrears', label: 'Now in arrears', format: (x) => pct(x, 1), heat: heatVsAvg(a.sales.earlyArrears || 0.01) },
              ]}
            />
          </SubPanel>
          <SubPanel title="Performance per sales/RM: quantity vs quality" subtitle="Top 5 by YTD booking">
            <DataTable
              rows={a.sales.topRms}
              columns={[
                { key: 'name', label: 'Sales/RM', align: 'left' },
                { key: 'bookingB', label: 'Booking (Rp B)', format: (x) => x.toFixed(1) },
                { key: 'yoy', label: 'YoY', format: yoyText, heat: yoyHeat },
                { key: 'arrears', label: 'In arrears', format: (x) => pct(x, 0), heat: heatVsAvg(a.sales.earlyArrears || 0.01) },
                { key: 'exception', label: 'Price exception', format: (x) => (x == null ? 'N/A' : pct(x, 0)), heat: (x) => (x == null || a.sales.exception == null ? null : heatVsAvg(a.sales.exception || 0.01)(x)) },
              ]}
            />
          </SubPanel>
        </div>
      </Section>
    </Page>
  );
}

/* ================= KPR collection monitoring ================= */

export function KprCollection({ go, kprRegion, setKprRegion }: ScreenProps) {
  const { data: kprData, loading, error, reload } = useApiData('/api/v1/kpr/dashboard/');
  const activeRegion = kprData?.views?.[kprRegion] ? kprRegion : 'All regions';
  const v = kprData?.views?.[activeRegion];

  if (!v) {
    return (
      <Page
        title="KPR collection monitoring"
        subtitle="Mortgage arrears and recovery"
        backLabel="Back to product selection"
        onBack={() => go('products')}
      >
        <PageTabs tabs={KPR_TABS} active="kprCollection" go={go} />
        <ApiNotice loading={loading} error={error} onRetry={reload} />
      </Page>
    );
  }

  const c = v.collection;
  const s = c.summary;
  const k = kprSample.collectionKpis;
  const unitLabel = v.unitLabel;
  const arrearsBuckets = c.buckets.filter((b: any) => b.name !== 'Current');

  return (
    <Page
      title="KPR collection monitoring"
      subtitle={`Mortgage arrears and recovery${activeRegion === 'All regions' ? '' : ' • ' + activeRegion} • Source: ${kprData.source}`}
      backLabel="Back to product selection"
      onBack={() => go('products')}
    >
      <KprHeader go={go} active="kprCollection" kprData={kprData} kprRegion={activeRegion} setKprRegion={setKprRegion} />
      <ApiNotice source={kprData.source} sourceMode={kprData.sourceMode} />

      <Section n={1} title="Collection summary">
        <KpiRow
          items={[
            { label: 'OS in arrears (DPD 1+)', value: rp(s.arrearsB), note: `${pct(s.arrearsShare)} of portfolio`, color: 'red' },
            { label: 'Accounts in arrears', value: num(s.arrearsAccounts), note: 'DPD 1 or more', color: 'orange' },
            { label: 'DPD 30+', value: pct(s.dpd30), note: '% of outstanding', color: 'orange' },
            { label: 'NPL gross', value: pct(s.npl, 2), note: 'Kol 3-5, % of outstanding', color: 'red' },
            { label: 'Cure rate (this month)', value: pct(k.cureRate, 0), note: `Sample data • target ${k.cureTarget}%`, color: 'navy' },
            { label: 'PTP kept rate', value: pct(k.ptpKept, 0), note: `Sample data • target ${k.ptpTarget}%`, color: 'navy' },
          ]}
        />
        <SubPanel title="DPD 30+ last 12 months (%)" sample>
          <VBars items={kprSample.dpd30Trend} format={(x) => x.toFixed(1)} color="#f0c08a" lastColor={COLORS.red} />
        </SubPanel>
      </Section>

      <Section n={2} title="DPD buckets and account flow">
        <div className="grid-1-1">
          <SubPanel title="Outstanding distribution per bucket">
            <StackedBar segments={c.buckets.map((b: any) => ({ label: b.name === '>90' ? 'NPL' : b.name, value: b.share, color: BUCKET_COLORS[b.name] }))} />
            <DataTable
              rows={arrearsBuckets}
              columns={[
                { key: 'name', label: 'Bucket', align: 'left', format: (x) => BUCKET_LABEL[x] || x },
                { key: 'accounts', label: 'Accounts', format: num },
                { key: 'osB', label: 'OS (Rp T)', format: osT },
                { key: 'handling', label: 'Managed' },
              ]}
            />
          </SubPanel>
          <SubPanel
            title="Roll rate and cure rate per bucket (this month, % accounts)"
            sample
            footnote="Cure = back to current. Red cell: exceeds target. Roll 31-60 and 61-90 worsened 3 months in a row."
          >
            <DataTable
              rows={kprSample.cureByBucket}
              columns={[
                { key: 'name', label: 'Bucket', align: 'left', format: (x) => (x === '>90' ? '> 90' : x) },
                { key: 'cure', label: 'Cure', format: (x) => pct(x), heat: (x) => (x >= 40 ? 'good' : null) },
                { key: 'stay', label: 'Stay', format: (x) => pct(x) },
                { key: 'rollUp', label: 'Roll up', format: (x) => pct(x), heat: (x, r) => (r.target != null && x > r.target ? 'bad' : null) },
                { key: 'target', label: 'Roll target', format: (x) => (x == null ? 'n/a' : `< ${x}%`) },
              ]}
            />
          </SubPanel>
        </div>
      </Section>

      <div className="grid-1-1">
        <Section n={3} title={`${unitLabel} and ${v.worstLabel.toLowerCase()}`}>
          <DataTable
            rows={c.units}
            columns={[
              { key: 'name', label: unitLabel, align: 'left' },
              { key: 'dpd1', label: 'DPD 1+', format: (x) => pct(x) },
              { key: 'dpd30', label: 'DPD 30+', format: (x) => pct(x), heat: heatVsAvg(s.dpd30) },
              { key: 'arrearsAccounts', label: 'Accounts', format: num },
              { key: 'worstName', label: `Worst ${v.worstLabel.toLowerCase()}`, format: (x, r) => `${x} ${pct(r.worstValue)}` },
            ]}
          />
        </Section>
        <Section n={4} title="Delinquency segment">
          <p className="panel-sub">DPD 30+ per segment</p>
          <TrackBars
            items={c.segments.map((x: any) => ({ ...x, label: segLabel(x.label) }))}
            format={(x) => pct(x)}
            colorFor={(x) => (x.value >= s.dpd30 * 1.1 ? 'red' : 'orange')}
          />
          <p className="sub-footnote">Channel rows show the worst and best channel; vintage row shows the worst vintage.</p>
        </Section>
      </div>

      <div className="grid-1-1">
        <Section n={5} title="Restructuring">
          <KpiRow
            items={[
              { label: 'OS restructured', value: rp(c.restructuring.osB), note: `${pct(c.restructuring.share)} portfolio`, color: 'navy' },
              { label: 'Accounts', value: num(c.restructuring.accounts), note: 'Status = Restructured', color: 'navy' },
              { label: 'Re-default', value: pct(c.restructuring.redefault), note: 'Restructured, now DPD 1+', color: 'red' },
            ]}
          />
          <DataTable
            rows={c.restructuring.byProduct}
            columns={[
              { key: 'name', label: 'Product', align: 'left' },
              { key: 'accounts', label: 'Accounts', format: num },
              { key: 'performing', label: 'Performing', format: (x) => pct(x, 0), heat: (x) => (x >= 85 ? 'good' : 'warn') },
              { key: 'redefault', label: 'Re-default', format: (x) => pct(x, 0), heat: heatVsAvg(c.restructuring.redefault) },
            ]}
          />
        </Section>
        <Section n={6} title="Recovery and NPL management" sample>
          <DataTable
            rows={kprSample.recovery}
            columns={[
              { key: 'name', label: 'Stage', align: 'left' },
              { key: 'accounts', label: 'Accounts', format: num },
              { key: 'osB', label: 'OS (Rp B)', format: (x) => num(x) },
              { key: 'days', label: 'Average days', format: (x) => (x == null ? 'n/a' : x) },
            ]}
          />
          <TrackBars
            items={[
              { label: 'Recovery rate', value: kprSample.recoveryRate, color: 'orange' },
              { label: 'Auction vs market price', value: kprSample.auctionVsMarket, color: 'orange' },
            ]}
            max={100}
            format={(x) => pct(x, 0)}
          />
          <p className="sub-footnote">Average auction price relative to market value.</p>
        </Section>
      </div>
    </Page>
  );
}

/* ================= Personal Loan audit dashboard ================= */

export function PersonalLoanAudit({ go }: { go: Go }) {
  const d = plSample;
  const plNpl = 3.92;
  return (
    <Page
      title="Personal Loan Portfolio: audit dashboard"
      subtitle="Position: Oct 2026"
      backLabel="Back to product selection"
      onBack={() => go('products')}
    >
      <div className="sample-banner">
        <SampleTag text="Sample data" /> No Personal Loan extract is connected yet. All figures on this page are
        illustrative, copied from the reference design.
      </div>

      <Section n={1} title="Portfolio summary">
        <KpiRow items={d.summary} />
        <SubPanel title="Outstanding last 12 months (Rp T)">
          <VBars items={d.osTrend} format={(x) => x.toFixed(1)} color="#c9c3dc" />
        </SubPanel>
      </Section>

      <Section n={2} title="Asset quality: NPL, DPD, AQT">
        <div className="grid-1-1">
          <SubPanel title="Collectibility distribution (% outstanding)">
            <StackedBar segments={d.quality.map((q, i) => ({ ...q, color: [KOL_COLORS[0], KOL_COLORS[1], KOL_COLORS[2], KOL_COLORS[4]][i] }))} />
            <h4 className="mini-title">NPL per origination vintage</h4>
            <TrackBars
              items={d.vintage}
              max={8}
              format={(x) => pct(x)}
              colorFor={(x) => (x.value >= 5 ? 'red' : 'slate')}
            />
          </SubPanel>
          <SubPanel title="Migration matrix (roll rate) this month, % accounts" footnote={d.earlyDelinquency}>
            <RollMatrix cols={d.rollMatrix.cols} rows={d.rollMatrix.rows} />
          </SubPanel>
        </div>
      </Section>

      <Section n={3} title="Product and debtor segment">
        <DataTable
          rows={d.products}
          columns={[
            { key: 'name', label: 'Product', align: 'left' },
            { key: 'osT', label: 'OS (Rp T)', format: (x) => x.toFixed(1) },
            { key: 'share', label: 'Share', format: (x) => pct(x, 0) },
            { key: 'npl', label: 'NPL', format: (x) => pct(x), heat: heatVsAvg(plNpl) },
            { key: 'rate', label: 'Effective interest', format: (x) => pct(x) },
            { key: 'avgLimitMn', label: 'Average plafond', format: (x) => `Rp ${x} mn` },
            { key: 'tenor', label: 'Tenor', format: (x) => `${x} months` },
          ]}
        />
        <div className="grid-1-1">
          <SubPanel title="Debtor income segment (share OS)">
            <TrackBars items={d.income.map((x) => ({ ...x, color: 'slate' }))} max={50} format={(x) => pct(x, 0)} />
          </SubPanel>
          <SubPanel title="DBR ratio at contract signing and NPL">
            <DataTable
              rows={d.dbr}
              columns={[
                { key: 'name', label: 'DBR', align: 'left' },
                { key: 'share', label: 'Share', format: (x) => pct(x, 0) },
                { key: 'npl', label: 'NPL', format: (x) => pct(x), heat: heatVsAvg(plNpl) },
              ]}
            />
          </SubPanel>
        </div>
      </Section>

      <Section n={4} title="Region and area">
        <DataTable
          rows={d.regions}
          columns={[
            { key: 'name', label: 'Region', align: 'left' },
            { key: 'osT', label: 'OS (Rp T)', format: (x) => x.toFixed(1) },
            { key: 'npl', label: 'NPL', format: (x) => pct(x), heat: (x) => (x >= 4.5 ? 'bad' : x >= 2 ? 'warn' : 'good') },
            { key: 'dpd30', label: 'DPD 30+', format: (x) => pct(x) },
            { key: 'rollNpl', label: 'Roll rate to NPL', format: (x) => pct(x) },
            { key: 'worst', label: 'Area with highest NPL' },
          ]}
        />
        <p className="sub-footnote">
          Reference regions converted to the 6 CA Platform regions (Jawa Barat + Jawa Tengah-DIY, Kalimantan + Sulawesi-Timur
          combined, weighted by OS). The reference has no Syariah figures.
        </p>
      </Section>

      <div className="grid-1-1">
        <Section n={5} title="Channel">
          <DataTable
            rows={d.channels}
            columns={[
              { key: 'name', label: 'Channel', align: 'left' },
              { key: 'share', label: 'Share booking', format: (x) => pct(x, 0) },
              { key: 'fpd', label: 'FPD', format: (x) => pct(x), heat: (x) => (x < 1 ? 'good' : 'bad') },
              { key: 'npl', label: 'NPL', format: (x) => pct(x), heat: (x) => (x < 2 ? 'good' : x < 4 ? 'warn' : 'bad') },
            ]}
          />
          <p className="sub-footnote">{d.channelNote}</p>
        </Section>
        <Section n={6} title="Pricing">
          <p className="panel-sub">Effective interest per credit score band vs risk cost</p>
          <DataTable
            rows={d.pricing}
            columns={[
              { key: 'name', label: 'Score', align: 'left' },
              { key: 'rate', label: 'Interest', format: (x) => pct(x) },
              { key: 'npl', label: 'NPL', format: (x) => pct(x) },
              {
                key: 'margin',
                label: 'Real margin*',
                format: (x) => `${x >= 0 ? '+' : ''}${pct(x)}`,
                heat: (x) => (x < 0 ? 'bad' : x < 1 ? 'warn' : 'good'),
              },
            ]}
          />
          <p className="sub-footnote">{d.pricingNote}</p>
        </Section>
      </div>

      <Section n={7} title="Sales performance">
        <KpiRow items={d.salesKpis} />
        <div className="grid-1-1">
          <div>
            <SubPanel title="Monthly booking vs target (Rp T). Yellow line = target.">
              <VBars
                items={d.monthlyBooking.map((m) => ({
                  ...m,
                  compare: d.monthlyTargetT,
                  color: m.value >= d.monthlyTargetT ? '#7cc576' : '#c9c3dc',
                }))}
                format={(x) => x.toFixed(2)}
                seriesLabel="Booking"
                compareLabel="Target"
                compareColor="#e0b400"
              />
            </SubPanel>
            <SubPanel title="Application funnel (this month)">
              <TrackBars
                items={d.funnel.map((f, i) => ({ ...f, color: i === d.funnel.length - 1 ? 'green' : 'slate' }))}
                max={d.funnel[0].value}
                format={(x) => num(x)}
              />
            </SubPanel>
          </div>
          <SubPanel title="Sales/RM: quantity vs quality">
            <DataTable
              rows={d.salesRm}
              columns={[
                { key: 'name', label: 'Sales', align: 'left' },
                { key: 'bookingB', label: 'Booking (Rp B)' },
                { key: 'achievement', label: 'Achievement', format: (x) => pct(x, 0), heat: (x) => (x >= 100 ? 'good' : x < 80 ? 'bad' : null) },
                { key: 'fpd', label: 'FPD', format: (x) => pct(x), heat: (x) => (x >= 2 ? 'bad' : 'good') },
                { key: 'override', label: 'Score override', format: (x) => pct(x, 0), heat: (x) => (x >= 10 ? 'bad' : null) },
              ]}
            />
          </SubPanel>
        </div>
        <p className="callout">{d.salesNote}</p>
      </Section>
    </Page>
  );
}
