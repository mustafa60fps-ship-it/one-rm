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
  // 4. Region and area. Reference regions converted to the 6 CA Platform regions:
  // Jawa Barat + Jawa Tengah-DIY -> Jabar & Jateng; Kalimantan + Sulawesi-Timur -> Indonesia Timur & Kalimantan
  // (rates weighted by OS). The reference has no Syariah figures.
  regions: [
    { name: 'Jakarta', osT: 8.1, npl: 3.4, dpd30: 6.0, rollNpl: 2.1, worst: 'Bekasi 4.6%' },
    { name: 'Jabar & Jateng', osT: 5.5, npl: 3.8, dpd30: 6.6, rollNpl: 2.4, worst: 'Bandung 4.8%' },
    { name: 'Jawa Timur & Bali Nusra', osT: 2.6, npl: 3.8, dpd30: 6.6, rollNpl: 2.4, worst: 'Surabaya 4.5%' },
    { name: 'Sumatera', osT: 2.7, npl: 5.1, dpd30: 8.9, rollNpl: 3.4, worst: 'Medan 6.2%' },
    { name: 'Indonesia Timur & Kalimantan', osT: 2.5, npl: 5.2, dpd30: 8.9, rollNpl: 3.6, worst: 'Pontianak 7.0%' },
  ],
  // 5. Channel
  channels: [
    { name: 'Payroll/partnership', share: 38, fpd: 0.3, npl: 1.6 },
    { name: 'Branch', share: 24, fpd: 0.9, npl: 3.3 },
    { name: 'Digital', share: 21, fpd: 3.4, npl: 7.2 },
    { name: 'Telesales', share: 11, fpd: 2.6, npl: 5.9 },
    { name: 'DSA/agent', share: 6, fpd: 3.9, npl: 8.1 },
  ],
  channelNote: 'Digital, telesales, and DSA: 38% of booking but 61% of total NPL.',
  // 6. Pricing
  pricing: [
    { name: 'A (high)', rate: 11.5, npl: 1.2, margin: 6.1 },
    { name: 'B', rate: 15.0, npl: 3.5, margin: 3.2 },
    { name: 'C', rate: 19.5, npl: 7.9, margin: 0.4 },
    { name: 'D (low)', rate: 22.0, npl: 14.2, margin: -3.8 },
  ],
  pricingNote: '*Interest less cost of funds, opex, and cost of credit. Exceptions outside the pricing scheme: 4.1% of booking. Provision/admin fees are audited against price transparency provisions.',
  // 7. Sales performance
  salesKpis: [
    { label: 'Booking YTD', value: 'Rp 11.8 T', note: '104% of target', color: 'red' },
    { label: 'Booking Oct', value: 'Rp 1.26 T', note: '+8% MoM', color: 'navy' },
    { label: 'Approval rate', value: '58%', note: 'target 55%', color: 'green' },
    { label: 'Processing time', value: '1.4 days', note: 'target 2 days', color: 'green' },
    { label: 'Score override', value: '5.3%', note: '+1.1 pt', color: 'orange' },
    { label: 'Early repayment', value: '9.4%', note: 'target 8%', color: 'orange' },
  ],
  // Monthly values read from the reference bar heights (Jan-Oct add up to Booking YTD Rp 11.8 T)
  monthlyTargetT: 1.13,
  monthlyBooking: [
    { label: 'Nov', value: 1.02 }, { label: 'Dec', value: 1.05 }, { label: 'Jan', value: 1.08 }, { label: 'Feb', value: 1.1 },
    { label: 'Mar', value: 1.11 }, { label: 'Apr', value: 1.12 }, { label: 'May', value: 1.12 }, { label: 'Jun', value: 1.12 },
    { label: 'Jul', value: 1.24 }, { label: 'Aug', value: 1.28 }, { label: 'Sep', value: 1.36 }, { label: 'Oct', value: 1.26 },
  ],
  funnel: [
    { label: 'Submission', value: 46200 },
    { label: 'Passed scoring', value: 31400 },
    { label: 'Approved', value: 26800 },
    { label: 'Disbursement', value: 24000 },
  ],
  salesRm: [
    { name: 'TS-2204 (Medan)', bookingB: 86, achievement: 142, fpd: 4.8, override: 17 },
    { name: 'DSA-0912 (Pontianak)', bookingB: 64, achievement: 131, fpd: 5.2, override: 21 },
    { name: 'CB-0310 (Jakarta)', bookingB: 71, achievement: 102, fpd: 0.6, override: 2 },
    { name: 'CB-0745 (Makassar)', bookingB: 29, achievement: 58, fpd: 0.7, override: 1 },
  ],
  salesNote: 'Sales above 130% achievement have 5 times higher FPD and score override above 15%. Test sampling of income documents and data verification (KTP, payslip).',
};
