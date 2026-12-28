import { expect, test, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { RmSummary } from './Summary';
import { ACCOUNTS } from './accounts';
import { ONERM } from './data/rmRegionData';
import { render } from '@testing-library/react';
import { RmBulletin, RM_FINDINGS } from '../bulletin/Bulletin';

// Made-up rows from backend/tests/test_sql_source.py
vi.mock('./data/rmRegionData', () => import('../../test/onerm.json'));
vi.mock('./data/rmErData', () => import('../../test/onerm.json'));
vi.mock('./data/rmSampleData', () => import('../../test/onerm.json'));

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
  // Kol 2 and above card (Kol 2-5), with Kol 2 alone in its note
  expect(text).toContain(`${num(active.filter((a) => a.kol >= 2).length)} Kol 2 and above accounts`);
  expect(text).toContain(`of which Kol 2 (special mention): ${num(active.filter((a) => a.kol === 2).length)} accounts`);
  ['Sharia', 'Conventional'].forEach((t) => {
    const list = active.filter((a) => a.branchType === t);
    const tOs = list.reduce((s, a) => s + a.osJt, 0);
    expect(text).toContain(`NPL ${((list.filter((a) => a.npl).reduce((s, a) => s + a.osJt, 0) / tOs) * 100).toFixed(1)}%`);
  });

  // ER: per-ER potential issues, and flagged accounts = "Potential issues" in the KPI row
  expect(html).toContain('title="ER-02 Analisa Kesesuaian Pricing: 1"');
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

test('bulletin key findings are the fixed sentences, filled with the Summary figures', () => {
  ['All areas', ...ONERM.regions.map((r) => r.name)].forEach((area) => {
    const { baseElement, unmount } = render(<RmBulletin area={area} onClose={() => {}} />);
    const items = [...baseElement.querySelectorAll('.bl-findings li')].map((li) => li.lastChild?.textContent ?? '');
    expect(items).toHaveLength(RM_FINDINGS.length);
    items.forEach((t, i) => {
      expect(t).not.toMatch(/[{}]|undefined|NaN/);
      // same words as the template, only the figures differ
      const pattern = RM_FINDINGS[i].text.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{\w+\\?\}|\{\w+\}/g, '(.+)');
      expect(t).toMatch(new RegExp(`^${pattern}$`));
    });
    unmount();
  });
  const { baseElement } = render(<RmBulletin area="All areas" onClose={() => {}} />);
  const active = ACCOUNTS.filter((a) => a.status === 'Aktif');
  const npl = active.filter((a) => a.npl);
  expect(baseElement.textContent).toContain(`in ${num(npl.length)} accounts (Kol 3-5)`);
  expect(baseElement.textContent).toContain(`${num(ACCOUNTS.filter((a) => a.ers).length)} accounts are flagged by at least one ER`);
});
