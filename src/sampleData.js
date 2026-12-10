// Illustrative figures copied from the reference designs.
// They cover things the current data extracts cannot show yet:
//   - KPR: roll rates, cure / PTP / recovery and history need month-by-month snapshots or collection data
//   - Personal Loan: no Personal Loan extract is connected yet
// Every panel that uses these is marked "Sample data" on screen.

export const kprSample = {
  rollMatrix: {
    cols: ['Current', 'DPD 1-30', '31-60', '61-90', 'NPL'],
    rows: [
      { from: 'Current', values: [96.8, 3.1, 0.1, 0.0, 0.0] },
      { from: 'DPD 1-30', values: [48.2, 36.5, 15.3, 0.0, 0.0] },
      { from: '31-60', values: [18.4, 12.0, 29.1, 40.5, 0.0] },
      { from: '61-90', values: [9.1, 4.3, 6.2, 32.0, 48.4] },
    ],
  },
  collectionKpis: { cureRate: 46, cureTarget: 50, ptpKept: 62, ptpTarget: 70, recoveryMtdB: 142, recoveryPctTarget: 78 },
  dpd30Trend: [
    { label: 'Jan', value: 4.6 }, { label: 'Feb', value: 4.7 }, { label: 'Mar', value: 4.8 }, { label: 'Apr', value: 4.8 },
    { label: 'May', value: 4.9 }, { label: 'Jun', value: 5.0 }, { label: 'Jul', value: 5.0 }, { label: 'Aug', value: 5.1 },
    { label: 'Sep', value: 5.2 }, { label: 'Oct', value: 5.3 }, { label: 'Nov', value: 5.4 }, { label: 'Dec', value: 5.6 },
  ],
  cureByBucket: [
    { name: '1-30', cure: 48.2, stay: 36.5, rollUp: 15.3, target: 12 },
    { name: '31-60', cure: 18.4, stay: 12.0, rollUp: 69.6, target: 55 },
    { name: '61-90', cure: 9.1, stay: 6.2, rollUp: 84.7, target: 70 },
    { name: '>90', cure: 2.1, stay: 91.0, rollUp: 6.9, target: null },
  ],
  recovery: [
    { name: 'Auction process', accounts: 285, osB: 198, days: 210 },
    { name: 'AYDA', accounts: 64, osB: 82, days: 380 },
    { name: 'Write-off (YTD)', accounts: 172, osB: 118, days: null },
  ],
  recoveryRate: 63,
  auctionVsMarket: 72,
};

export const plSample = {
  summary: [
    { label: 'Outstanding', value: 'Rp 21.4 T', note: '+2.3% MoM', color: 'red' },
    { label: 'Number of debtors', value: '412,600', note: '+1.7% MoM', color: 'navy' },
    { label: 'NPL gross', value: '3.92%', note: '+0.21 pt', color: 'orange' },
    { label: 'NPL coverage', value: '142%', note: '+3 pt', color: 'green' },
    { label: 'Effective yield', value: '14.8%', note: '+10 bps', color: 'navy' },
    { label: 'Average DBR', value: '38%', note: '+1 pt', color: 'orange' },
  ],
  osTrend: [
    { label: 'Nov', value: 19.0 }, { label: 'Dec', value: 19.2 }, { label: 'Jan', value: 19.4 }, { label: 'Feb', value: 19.6 },
    { label: 'Mar', value: 19.8 }, { label: 'Apr', value: 20.0 }, { label: 'May', value: 20.2 }, { label: 'Jun', value: 20.4 },
    { label: 'Jul', value: 20.6 }, { label: 'Aug', value: 20.8 }, { label: 'Sep', value: 21.0 }, { label: 'Oct', value: 21.4 },
  ],
  quality: [
    { label: 'Current', value: 88.4 },
    { label: 'DPD 1-30', value: 5.2 },
    { label: 'DPD 31-90', value: 2.5 },
    { label: 'NPL', value: 3.9 },
  ],
  vintage: [
    { label: 'Vintage 2021', value: 3.1 }, { label: 'Vintage 2022', value: 4.6 }, { label: 'Vintage 2023', value: 6.2 },
    { label: 'Vintage 2024', value: 5.4 }, { label: 'Vintage 2025', value: 3.0 }, { label: 'Vintage 2026', value: 1.1 },
  ],
  rollMatrix: {
    cols: ['Current', 'DPD 1-30', '31-60', '61-90', 'NPL'],
    rows: [
      { from: 'Current', values: [95.1, 4.7, 0.2, 0.0, 0.0] },
      { from: 'DPD 1-30', values: [41.0, 33.2, 25.8, 0.0, 0.0] },
      { from: '31-60', values: [14.3, 9.1, 26.0, 50.6, 0.0] },
      { from: '61-90', values: [5.2, 3.0, 4.4, 24.0, 63.4] },
    ],
  },
  earlyDelinquency: 'Early delinquency (FPD, SPD, TPD): 1.6% / 2.3% / 2.9%. Roll rate worsens to NPL, no recovery.',
  products: [
    { name: 'Payroll loan', osT: 9.2, share: 43, npl: 1.6, rate: 12.0, avgLimitMn: 48, tenor: 42 },
    { name: 'KTA reguler', osT: 6.6, share: 31, npl: 4.4, rate: 15.5, avgLimitMn: 36, tenor: 36 },
    { name: 'KTA digital', osT: 3.5, share: 16, npl: 7.8, rate: 21.0, avgLimitMn: 12, tenor: 18 },
    { name: 'Top-up personal loan', osT: 2.1, share: 10, npl: 4.9, rate: 16.2, avgLimitMn: 28, tenor: 30 },
  ],
  income: [
    { label: '< Rp 5 mn', value: 22 }, { label: 'Rp 5-10 mn', value: 41 },
    { label: 'Rp 10-20 mn', value: 26 }, { label: '> Rp 20 mn', value: 11 },
  ],
  dbr: [
    { name: '< 30%', share: 34, npl: 1.9 },
    { name: '30-50%', share: 49, npl: 4.0 },
    { name: '> 50%', share: 17, npl: 8.6 },
  ],
};
