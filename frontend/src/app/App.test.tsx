import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

beforeEach(() => {
  window.scrollTo = jest.fn();
  global.fetch = jest.fn((url) => {
    if (url.includes('/api/v1/rm/analytics/')) {
      return Promise.resolve({
        ok: true,
        json: async () => ({
          asOf: '11 Dec 2026',
          source: 'OCTOBank_Mortgage_Dummy_Customers_10000.xlsx',
          sourceMode: 'excel',
          rmRegionList: [
            { name: 'Jakarta', plafondT: 7.5, outstandingT: 4.1, issues: 520, atRiskT: 0.4, level: 'med' },
          ],
          rmAreas: ['All areas', 'Jakarta'],
          rmAnalytics: {
            'All areas': {
              funnel: { signals: 9086, qualified: 5200, accepted: 3380, contacted: 2298, converted: 988 },
              highPriority: 1400,
              potentialT: 7.2,
              estConversionB: 1368.0,
              contactedChangePp: 6,
              actions: [{ title: 'Mortgage refinancing', clients: 400, valueB: 600 }],
            },
          },
        }),
      });
    }
    if (url.includes('/api/v1/er/dashboard/')) {
      return Promise.resolve({
        ok: true,
        json: async () => ({ quarters: ['Q4 2025', 'Q1 2026', 'Q2 2026', 'Q3 2026'], currentQuarter: 'Q3 2026', ers: [] }),
      });
    }
    return Promise.resolve({ ok: true, json: async () => ({}) });
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('shows the main menu and opens the CA Platform module', async () => {
  render(<App />);
  expect(screen.getByText(/One workspace. Three analytical views./i)).toBeInTheDocument();
  fireEvent.click(screen.getAllByText('Open module')[0]);
  expect(await screen.findByText(/ER Dashboard/i)).toBeInTheDocument();
});

test('opens One RM Analytics region list from Django API', async () => {
  render(<App />);
  fireEvent.click(screen.getAllByText('Open module')[1]);
  await waitFor(() => expect(screen.getByText('Jakarta')).toBeInTheDocument());
  expect(screen.getAllByText(/Rp 7.50 T/i).length).toBeGreaterThan(0);
});
