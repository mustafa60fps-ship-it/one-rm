import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from './App';
import oneRm from '../test/onerm.json';

const detail = 'Fill in SERVER, DATABASE, MORTGAGE_VIEW in scripts/db_settings.py first.';
const card = (name: string, value: string, target: string) => ({ name, icon: 'doc', value, share: '', growth: '', color: 'red', target });
const overview = { detail, regions: [], regional: null, mortgage: null, products: [
  card('Mortgage', 'No data yet', 'kprAudit'), card('Personal Loan', 'Not Connected Yet', 'plAudit'),
  card('Wealth Credit Line', 'Not Connected Yet', 'wclAudit'),
] };
const ok = (body: unknown) => ({ ok: true, json: async () => body });
const failed = { ok: false, status: 503, json: async () => ({ detail }) };

beforeEach(() => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  // SQL Server not filled in, as in a fresh clone
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.includes('/overview/') ? ok(overview) : failed)));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const openModule = (n: number) => fireEvent.click(screen.getAllByText('Open module')[n]);

test('pages without a data source say Not Connected Yet and ask the API for nothing', async () => {
  render(<App />);
  expect(screen.getByText(/One workspace. Three analytical views./i)).toBeInTheDocument();
  openModule(0);
  expect(screen.getByText('Not Connected Yet')).toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText(/Back to main menu/));
  openModule(2);
  expect(await screen.findAllByText('Not Connected Yet')).toHaveLength(2);
  for (const [i, name] of [[1, 'Personal Loan'], [2, 'Wealth Credit Line']] as const) {
    fireEvent.click((await screen.findAllByText(/Open dashboard/))[i]);
    expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    expect(screen.getByText('Not Connected Yet')).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Back to product selection/));
  }
});

test('One RM and Mortgage show why the data cannot be read; Retry loads it', async () => {
  render(<App />);
  openModule(2);
  fireEvent.click((await screen.findAllByText(/Open dashboard/))[0]);
  expect(await screen.findByText(detail)).toBeInTheDocument();
  fireEvent.click(screen.getByText(/Back to product selection/));
  fireEvent.click(screen.getByText(/Back to main menu/));

  openModule(1);
  expect(await screen.findByText(detail)).toBeInTheDocument();
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ok(url.endsWith('/regions') ? oneRm.ONERM : oneRm)));
  fireEvent.click(screen.getByText('Retry'));
  expect(await screen.findByText('Sumatera')).toBeInTheDocument();
});

const options = (label: string) => [...screen.getByLabelText<HTMLSelectElement>(label).options].map((o) => o.text);

test('Auditee Profile: the Area dropdown lists areas of the chosen region and filters the figures', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ok(url.endsWith('/regions') ? oneRm.ONERM : oneRm)));
  const { container } = render(<App />);
  openModule(1);
  fireEvent.click(await screen.findByText('All areas'));
  fireEvent.click(screen.getAllByText('Auditee Profile')[0]);
  expect(options('Region')).toEqual(['All regions', 'Jakarta', 'Sumatera']);
  expect(options('Area')).toEqual(['All areas', 'Jakarta Area I', 'Sumatera Area I']);

  fireEvent.change(screen.getByLabelText('Area'), { target: { value: 'Sumatera Area I' } });
  expect(container.querySelector('.rmer-banner-title')).toHaveTextContent('Sumatera Area I');
  expect(container.querySelector('.ap-summary')).toHaveTextContent('Sumatera Area I: 2 accounts, plafond Rp 800 Mio');

  // another region: its own areas only, and the old area no longer applies
  fireEvent.change(screen.getByLabelText('Region'), { target: { value: 'Jakarta' } });
  expect(options('Area')).toEqual(['All areas', 'Jakarta Area I']);
  expect(container.querySelector('.ap-summary')).toHaveTextContent('Jakarta: 3 accounts');
});
