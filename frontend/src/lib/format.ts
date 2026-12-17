// Money is stored in Rp billion. Shows "Rp 842.2 B" or "Rp 6.26 T".
export const rp = (b: number) => (b >= 1000 ? `Rp ${(b / 1000).toFixed(2)} T` : `Rp ${b.toFixed(1)} B`);
export const pct = (v: number | string, d = 1) => `${Number(v).toFixed(d)}%`;
export const num = (v: number | string) => Number(v).toLocaleString('en-US');

export type Heat = 'good' | 'warn' | 'bad';

// Colour a value against a benchmark (e.g. the portfolio average):
// clearly better = good, clearly worse = bad, otherwise warn. Higher = worse.
export const heatVsAvg = (avg: number) => (v: number): Heat => (v <= avg * 0.9 ? 'good' : v >= avg * 1.15 ? 'bad' : 'warn');
