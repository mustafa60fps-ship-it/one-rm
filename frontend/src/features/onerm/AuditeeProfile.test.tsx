import { expect, test, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AuditeeProfile } from './AuditeeProfile';
import { ONERM } from './data/rmRegionData';

// Expected values worked out by hand from the six made-up rows (Status = 1, NPL FLAG = 1; plafond tiers =
// audit-period accounts grouped per CIF).
// Made-up rows from backend/tests/test_sql_source.py
vi.mock('./data/rmRegionData', () => import('../../test/onerm.json'));
vi.mock('./data/rmErData', () => import('../../test/onerm.json'));
vi.mock('./data/rmSampleData', () => import('../../test/onerm.json'));

test('Auditee Profile: Sharia vs Conventional figures and section order match the source', () => {
  const html = renderToStaticMarkup(<AuditeeProfile region="All areas" />);
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  expect(text).toContain('Sharia 26.67% (Rp 800 Mio)');
  expect(text).toContain('Conventional 73.33% (Rp 2,200 Mio)');
  expect(text).toContain('Sharia: Plafond vs Outstanding (in Mio) 2 accounts');
  expect(text).toContain('Conventional: Plafond vs Outstanding (in Mio) 3 accounts');
  // NPL cases have their own bar chart (one bar per Branch Type), not a number in the corner of each card
  expect(text).toContain('NPL Cases: Sharia vs Conventional Conventional 33.33% of accounts • Sharia 50.00% of accounts');
  expect(text).toContain('Sharia: 1 NPL case (50.00% of its 2 accounts)');
  expect(text).toContain('Conventional: 1 NPL case (33.33% of its 3 accounts)');
  ['800', '600', '2,200', '1,500'].forEach((v) => expect(text).toContain(v));

  const order = ['Sharia vs Conventional', 'Property Breakdown', 'CIF Breakdown', 'Condition Breakdown',
    'Sales Performance', 'Booking Trend (As of)', 'Monthly Booking Trend'].map((s) => text.indexOf(s));
  expect(order.every((i, k) => i >= 0 && (k === 0 || i > order[k - 1]))).toBe(true);

  // Plafond Tier now lives in Property Breakdown (before CIF Breakdown)
  const tiers = text.slice(text.indexOf('Plafond Tier (CIF Level)'), text.indexOf('Interest Rate Breakdown'));
  expect(text.indexOf('Plafond Tier (CIF Level)')).toBeLessThan(order[2]);
  expect((tiers.match(/Mio \d+|Bio \d+/g) ?? []).map((s) => +s.split(' ')[1])).toEqual([0, 0, 1, 1, 0, 0, 0, 0]);

  expect(text).not.toContain('Number of Employees');
  expect(text).not.toContain('Outstanding Tier');
  expect((html.match(/>Branch Type</g) || []).length).toBe(7); // one Branch Type slicer per section
  ONERM.regions.forEach((r) => expect(() => renderToStaticMarkup(<AuditeeProfile region={r.name} />)).not.toThrow());
});
