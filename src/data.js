// Illustrative mock-up data. Replace with real figures or an API later.

export const modules = [
  {
    id: 'ca',
    title: 'CA Platform',
    icon: 'grid',
    color: 'red',
    desc: 'Enterprise portfolio overview with early-warning signals, risk concentration and productivity tracking.',
    target: 'ca',
  },
  {
    id: 'rm',
    title: 'One RM Analytics',
    icon: 'search',
    color: 'navy',
    desc: 'Customer and RM opportunity analytics designed to turn portfolio patterns into actionable conversations.',
    target: 'rmRegions',
  },
  {
    id: 'cl',
    title: 'Consumer Lending',
    icon: 'doc',
    color: 'green',
    desc: 'Product, region and branch performance with drill-downs for mortgage, personal loan, auto and wealth credit line.',
    target: 'products',
  },
];

export const caPlatform = {
  filters: ['All Regions', 'Consumer', 'SME', 'Oct 2026'],
  kpis: [
    { label: 'Outstanding balance', value: 'Rp 128.4 T', note: '+4.8% YoY', color: 'red' },
    { label: 'Active customers', value: '1.82 M', note: '+2.1% YoY', color: 'navy' },
    { label: 'NPL ratio', value: '2.31%', note: '-18 bps YoY', color: 'orange' },
    { label: 'Coverage ratio', value: '146%', note: '+7 pp YoY', color: 'green' },
    { label: 'Open alerts', value: '1,248', note: '182 high priority', color: 'red' },
  ],
  // Outstanding balance, Rp trillion, last 12 months
  trend: [
    { m: 'Nov', v: 120.4 }, { m: 'Dec', v: 121.0 }, { m: 'Jan', v: 121.3 },
    { m: 'Feb', v: 122.0 }, { m: 'Mar', v: 122.6 }, { m: 'Apr', v: 123.1 },
    { m: 'May', v: 123.8 }, { m: 'Jun', v: 124.7 }, { m: 'Jul', v: 125.3 },
    { m: 'Aug', v: 126.2 }, { m: 'Sep', v: 127.5 }, { m: 'Oct', v: 128.4 },
  ],
  alerts: [
    { label: 'Delinquency acceleration', count: 182, level: 'High' },
    { label: 'Rapid balance outflow', count: 146, level: 'High' },
    { label: 'Limit utilization >90%', count: 394, level: 'Med' },
    { label: 'Dormant high-value customers', count: 526, level: 'Med' },
  ],
};

// One RM Analytics, split by area.
// Each area holds raw figures; the KPIs on screen are calculated from them in App.js:
//   Qualified opportunities = funnel.qualified
//   High-priority clients   = highPriority (and its % of qualified)
//   Contacted this month    = funnel.contacted / funnel.accepted
//   Estimated conversion    = estConversionB, weighted rate = funnel.converted / funnel.qualified
// The six areas add up to "All areas".
// One RM Analytics: region list (first screen of the module).
// plafondT / outstandingT: Rp trillion. issues: count of accounts flagged with a potential issue
// (they add up to the 1,248 open alerts on the CA Platform view). atRiskT: Rp trillion at risk.
// level sets the coloured cell: 'high' = red, 'med' = yellow, 'low' = green.
// name must match a key in rmAnalytics below, so the row opens the right cockpit.
export const rmRegionList = [
  { name: 'Jakarta', plafondT: 46.8, outstandingT: 38.2, issues: 352, atRiskT: 1.9, level: 'high' },
  { name: 'Indonesia Timur & Kalimantan', plafondT: 21.4, outstandingT: 16.7, issues: 112, atRiskT: 0.4, level: 'low' },
  { name: 'Sumatera', plafondT: 23.6, outstandingT: 18.9, issues: 236, atRiskT: 0.8, level: 'med' },
  { name: 'Jawa Timur & Bali Nusra', plafondT: 25.7, outstandingT: 21.3, issues: 204, atRiskT: 0.7, level: 'med' },
  { name: 'Jabar & Jateng', plafondT: 33.0, outstandingT: 26.4, issues: 298, atRiskT: 1.2, level: 'high' },
  { name: 'Syariah', plafondT: 5.6, outstandingT: 4.1, issues: 46, atRiskT: 0.1, level: 'low' },
];

export const rmAreas = [
  'All areas',
  'Jakarta',
  'Indonesia Timur & Kalimantan',
  'Sumatera',
  'Jawa Timur & Bali Nusra',
  'Jabar & Jateng',
  'Syariah',
];

export const rmAnalytics = {
  'All areas': {
    funnel: { signals: 10842, qualified: 3842, accepted: 2471, contacted: 1681, converted: 734 },
    highPriority: 524, potentialT: 6.7, estConversionB: 1280, contactedChangePp: 9,
    actions: [
      { title: 'Mortgage top-up', clients: 312, valueB: 740 },
      { title: 'Wealth cross-sell', clients: 284, valueB: 515 },
      { title: 'Salary loan offer', clients: 198, valueB: 164 },
      { title: 'Retention outreach', clients: 146, valueB: 88 },
    ],
  },
  Jakarta: {
    funnel: { signals: 3336, qualified: 1153, accepted: 760, contacted: 522, converted: 219 },
    highPriority: 174, potentialT: 2.2, estConversionB: 410, contactedChangePp: 11,
    actions: [
      { title: 'Mortgage top-up', clients: 106, valueB: 199 },
      { title: 'Wealth cross-sell', clients: 97, valueB: 178 },
      { title: 'Salary loan offer', clients: 63, valueB: 47 },
      { title: 'Retention outreach', clients: 41, valueB: 26 },
    ],
  },
  'Indonesia Timur & Kalimantan': {
    funnel: { signals: 1339, qualified: 542, accepted: 350, contacted: 209, converted: 91 },
    highPriority: 68, potentialT: 0.8, estConversionB: 170, contactedChangePp: 6,
    actions: [
      { title: 'Mortgage top-up', clients: 35, valueB: 100 },
      { title: 'Wealth cross-sell', clients: 31, valueB: 78 },
      { title: 'Salary loan offer', clients: 30, valueB: 25 },
      { title: 'Retention outreach', clients: 18, valueB: 13 },
    ],
  },
  Sumatera: {
    funnel: { signals: 1747, qualified: 555, accepted: 341, contacted: 276, converted: 110 },
    highPriority: 82, potentialT: 0.9, estConversionB: 180, contactedChangePp: 8,
    actions: [
      { title: 'Mortgage top-up', clients: 57, valueB: 90 },
      { title: 'Wealth cross-sell', clients: 43, valueB: 73 },
      { title: 'Salary loan offer', clients: 33, valueB: 25 },
      { title: 'Retention outreach', clients: 23, valueB: 14 },
    ],
  },
  'Jawa Timur & Bali Nusra': {
    funnel: { signals: 1714, qualified: 696, accepted: 396, contacted: 250, converted: 141 },
    highPriority: 83, potentialT: 1.2, estConversionB: 220, contactedChangePp: 10,
    actions: [
      { title: 'Mortgage top-up', clients: 42, valueB: 143 },
      { title: 'Wealth cross-sell', clients: 47, valueB: 90 },
      { title: 'Salary loan offer', clients: 29, valueB: 27 },
      { title: 'Retention outreach', clients: 32, valueB: 17 },
    ],
  },
  'Jabar & Jateng': {
    funnel: { signals: 2380, qualified: 784, accepted: 541, contacted: 377, converted: 149 },
    highPriority: 102, potentialT: 1.4, estConversionB: 260, contactedChangePp: 9,
    actions: [
      { title: 'Mortgage top-up', clients: 62, valueB: 184 },
      { title: 'Wealth cross-sell', clients: 58, valueB: 80 },
      { title: 'Salary loan offer', clients: 37, valueB: 33 },
      { title: 'Retention outreach', clients: 27, valueB: 16 },
    ],
  },
  Syariah: {
    funnel: { signals: 326, qualified: 112, accepted: 83, contacted: 47, converted: 24 },
    highPriority: 15, potentialT: 0.2, estConversionB: 40, contactedChangePp: 4,
    actions: [
      { title: 'Mortgage top-up', clients: 10, valueB: 24 },
      { title: 'Wealth cross-sell', clients: 8, valueB: 16 },
      { title: 'Salary loan offer', clients: 6, valueB: 7 },
      { title: 'Retention outreach', clients: 5, valueB: 2 },
    ],
  },
};

export const regions = [
  { name: 'Jakarta', value: 'Rp 38.2 T', share: '31% of portfolio', color: 'red' },
  { name: 'Indonesia Timur & Kalimantan', value: 'Rp 16.7 T', share: '13% of portfolio', color: 'navy' },
  { name: 'Sumatera', value: 'Rp 18.9 T', share: '15% of portfolio', color: 'green' },
  { name: 'Jawa Timur & Bali Nusra', value: 'Rp 21.3 T', share: '17% of portfolio', color: 'green' },
  { name: 'Jabar & Jateng', value: 'Rp 26.4 T', share: '21% of portfolio', color: 'orange' },
  { name: 'Syariah', value: 'Rp 4.1 T', share: '3% of portfolio', color: 'navy' },
];

export const regional = {
  filters: ['Oct 2026', 'All Branches', 'All Products'],
  kpis: [
    { label: 'Outstanding balance', value: 'Rp 38.2 T', note: '+6.2% YoY', color: 'red' },
    { label: 'New bookings', value: 'Rp 2.84 T', note: '+6.9% MoM', color: 'navy' },
    { label: 'Approval rate', value: '71.4%', note: '+2.3 pp MoM', color: 'green' },
    { label: 'NPL ratio', value: '2.08%', note: '-12 bps YoY', color: 'orange' },
    { label: 'TAT median', value: '2.6 days', note: '-0.4 day MoM', color: 'green' },
  ],
  // Outstanding balance, Rp trillion
  products: [
    { label: 'Mortgage & @Work', value: 23.8, color: 'red' },
    { label: 'Indirect Auto', value: 6.9, color: 'navy' },
    { label: 'Personal Loan', value: 4.6, color: 'green' },
    { label: 'Wealth Credit Line', value: 2.9, color: 'orange' },
  ],
  // New bookings vs target, %, sorted highest first
  branches: [
    { label: 'Kelapa Gading', value: 116 },
    { label: 'Kebon Jeruk', value: 109 },
    { label: 'Pondok Indah', value: 104 },
    { label: 'Sudirman', value: 94 },
    { label: 'Thamrin', value: 90 },
  ],
  // Booking target, % (drawn as a line on the branch bars; bars at or above it are green)
  branchTarget: 100,
};

// Product selection screen (slide 6). Reached from the Consumer Lending module
// and from "Select product" on the regional dashboard.
// target: the screen each card opens (null = not built yet).
export const products = [
  { name: 'Mortgage & @Work', icon: 'doc', value: 'Rp 23.8 T', share: '62% of portfolio', growth: '+7.4% YoY', color: 'red', target: 'kprAudit' },
  { name: 'Wealth Credit Line', icon: 'grid', value: 'Rp 2.9 T', share: '8% of portfolio', growth: '+11.6% YoY', color: 'orange', target: null },
  { name: 'Personal Loan', icon: 'search', value: 'Rp 4.6 T', share: '12% of portfolio', growth: '+3.1% YoY', color: 'green', target: 'plAudit' },
  { name: 'Indirect Auto Business', icon: 'doc', value: 'Rp 6.9 T', share: '18% of portfolio', growth: '+4.8% YoY', color: 'navy', target: null },
];

export const mortgage = {
  filters: ['Oct 2026', 'All Branches', 'All Segments', 'New + Takeover'],
  kpis: [
    { label: 'Outstanding balance', value: 'Rp 23.8 T', note: '+7.4% YoY', color: 'red' },
    { label: 'Application value', value: 'Rp 3.42 T', note: '1,284 applications', color: 'navy' },
    { label: 'Approval rate', value: '73.8%', note: '+3.1 pp MoM', color: 'green' },
    { label: 'Median LTV', value: '68.4%', note: 'Within risk appetite', color: 'navy' },
    { label: 'NPL ratio', value: '1.72%', note: '-9 bps YoY', color: 'orange' },
  ],
  funnel: [
    { label: 'Submitted', value: 1284, color: 'navy' },
    { label: 'Document complete', value: 1082, color: 'slate' },
    { label: 'Approved', value: 799, color: 'green' },
    { label: 'Booked', value: 643, color: 'red' },
  ],
  // Share of outstanding balance by LTV band, % (placeholder split)
  ltv: [
    { label: '≤60%', value: 34, color: 'green' },
    { label: '61–70%', value: 31, color: 'navy' },
    { label: '71–80%', value: 24, color: 'orange' },
    { label: '>80%', value: 11, color: 'red' },
  ],
  // Shown in the middle of the risk-mix donut (same figure as the Median LTV KPI)
  ltvCenter: { value: '68.4%', label: 'Median LTV' },
  actions: [
    { title: 'Recover 96 stalled applications', sub: 'Rp 218 B pipeline' },
    { title: 'Review 41 high-LTV approvals', sub: 'LTV above 80%' },
    { title: 'Coach 6 branches below target', sub: '<90% booking target' },
    { title: 'Contact 128 refinancing leads', sub: 'High propensity score' },
  ],
};
