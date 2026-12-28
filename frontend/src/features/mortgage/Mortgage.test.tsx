import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { KprAudit, KprCollection } from './MortgagePages';

// Made-up rows from backend/tests/test_sql_source.py, as the API returns them
vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => (await import('../../test/mortgage.json')).default })));
afterEach(cleanup);

const props = { go: () => {}, region: 'Jakarta', rmArea: '', setRmArea: () => {}, kprRegion: 'All regions', setKprRegion: () => {} };

test('the Mortgage bulletin shows the same figures as the page, and says what is not in the data', async () => {
  const { baseElement } = render(<KprAudit {...props} />);
  expect(await screen.findByText('3 open accounts')).toBeInTheDocument();
  fireEvent.click(screen.getByText(/Export bulletin/));
  const text = baseElement.querySelector('.bl-findings')?.textContent ?? '';
  expect(text).toContain('LTV not in data');
  expect(text).toContain('Price exception: not in data');
  expect(baseElement.textContent).not.toMatch(/undefined|NaN/);
  expect(screen.getAllByText('3 open accounts')).toHaveLength(2);
});

test('collection page shows no made-up figures', async () => {
  render(<KprCollection {...props} />);
  expect((await screen.findAllByText(/Not in data/)).length).toBe(5);
});
