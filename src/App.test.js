import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';
import { ONERM } from './rmRegionData';

beforeEach(() => {
  window.scrollTo = jest.fn();
  global.fetch = jest.fn((url) => {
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

test('opens One RM Analytics region list from the generated One RM data', () => {
  render(<App />);
  fireEvent.click(screen.getAllByText('Open module')[1]);
  expect(screen.getByText(ONERM.regions[0].name)).toBeInTheDocument();
  expect(screen.getByText('All areas')).toBeInTheDocument();
});
