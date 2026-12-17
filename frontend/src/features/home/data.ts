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

// One RM Analytics: no numbers are kept here any more. Every One RM figure is calculated from the
// One RM dataset by scripts/build_onerm_data.py (src/rmRegionData.js, rmErData.js, rmSampleData.js).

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
    { label: 'Mortgage', value: 23.8, color: 'red' },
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
  { name: 'Mortgage', icon: 'doc', value: 'Rp 23.8 T', share: '62% of portfolio', growth: '+7.4% YoY', color: 'red', target: 'kprAudit' },
  { name: 'Wealth Credit Line', icon: 'grid', value: 'Rp 2.9 T', share: '8% of portfolio', growth: '+11.6% YoY', color: 'orange', target: 'wclAudit' },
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
