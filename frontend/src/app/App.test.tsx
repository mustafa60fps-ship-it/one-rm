import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from './App';

// Empty as in a fresh clone, whatever build_onerm_data.py has written since
vi.mock('../features/onerm/data/rmRegionData', () => ({
  ONERM: { source: '', sheet: '', systemDate: '', rows: 0, activeRows: 0, erWithResults: [], regions: [], notInSource: [] },
}));

beforeEach(() => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    if (url.includes('/api/v1/er/dashboard/')) {
      return Promise.resolve({
        ok: true,
        json: async () => ({ quarters: ['Q4 2025', 'Q1 2026', 'Q2 2026', 'Q3 2026'], currentQuarter: 'Q3 2026', ers: [] }),
      });
    }
    return Promise.resolve({ ok: true, json: async () => ({}) });
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('shows the main menu and opens the CA Platform module', async () => {
  render(<App />);
  expect(screen.getByText(/One workspace. Three analytical views./i)).toBeInTheDocument();
  fireEvent.click(screen.getAllByText('Open module')[0]);
  expect(await screen.findByText(/ER Dashboard/i)).toBeInTheDocument();
});

test('One RM and Mortgage without data say so; the other products stay reachable', async () => {
  const detail = 'Fill in SERVER, DATABASE, MORTGAGE_VIEW in scripts/db_settings.py first.';
  vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(url.includes('/overview/')
    ? { ok: true, json: async () => ({ detail, regions: [], regional: null, mortgage: null, products: [
      { name: 'Mortgage', icon: 'doc', value: 'No data yet', share: '', growth: '', color: 'red', target: 'kprAudit' },
      { name: 'Personal Loan', icon: 'doc', value: '', share: '', growth: '', color: 'green', target: 'plAudit' },
    ] }) }
    : { ok: false, status: 503, json: async () => ({ detail }) })));
  render(<App />);
  fireEvent.click(screen.getAllByText('Open module')[1]);
  expect(screen.getByText('No data yet')).toBeInTheDocument();
  fireEvent.click(screen.getByText(/Back to main menu/));
  fireEvent.click(screen.getAllByText('Open module')[2]);
  expect(await screen.findByText('No data yet')).toBeInTheDocument();
  expect(screen.getByText('Personal Loan')).toBeInTheDocument();
  fireEvent.click(screen.getAllByText(/Open dashboard/)[0]);
  expect(await screen.findByText(detail)).toBeInTheDocument();
});
