import { renderToStaticMarkup } from 'react-dom/server';
import { RmSummary } from './RmSummary';
import { ACCOUNTS } from './accounts';
import { ONERM } from './data/rmRegionData';
import { expect, test } from 'vitest';

const num = (n: number) => n.toLocaleString('en-US');
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('summary shows one band per tab, with the same figures as those tabs', () => {
  const active = ACCOUNTS.filter((a) => a.status === 'Aktif');
  const os = active.reduce((s, a) => s + a.osJt, 0);
  const npl = active.filter((a) => a.npl).reduce((s, a) => s + a.osJt, 0);
  const html = renderToStaticMarkup(<RmSummary region="All areas" openTab={() => {}} />);
  const text = textOf(html);

  ['Auditee Profile', 'One RM Analytics Testing'].forEach((t) => expect(text).toContain(t));
  expect(text).toContain(`${((npl / os) * 100).toFixed(1)}% NPL ratio`);

  // Kolektibilitas bars: tooltip "Kol k: n accounts • outstanding"
  [1, 2, 3, 4, 5].forEach((k) => expect(html).toContain(`title="Kol ${k}: ${num(active.filter((a) => a.kol === k).length)} accounts`));
  ['Sharia', 'Conventional'].forEach((t) => {
    const list = active.filter((a) => a.branchType === t);
    const tOs = list.reduce((s, a) => s + a.osJt, 0);
    expect(text).toContain(`NPL ${((list.filter((a) => a.npl).reduce((s, a) => s + a.osJt, 0) / tOs) * 100).toFixed(1)}%`);
  });

  // ER: per-ER potential issues, and flagged accounts = "Potential issues" in the KPI row
  expect(html).toContain('title="ER-02 Analisa Kesesuaian Pricing: 390"');
  const flagged = ACCOUNTS.filter((a) => a.ers).length;
  expect(flagged).toBe(ONERM.regions.reduce((s, r) => s + (r.issues || 0), 0));
  expect(text).toContain(`${num(flagged)} Accounts flagged`);
});

test('summary renders for every area and its flagged accounts match the region list', () => {
  ONERM.regions.forEach((r) => {
    const text = textOf(renderToStaticMarkup(<RmSummary region={r.name} openTab={() => {}} />));
    if (r.issues != null) expect(text).toContain(`${num(r.issues)} Accounts flagged`);
  });
});

