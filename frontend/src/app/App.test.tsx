import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from './App';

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

test('opens the One RM Analytics region list (One RM dataset)', () => {
  render(<App />);
  fireEvent.click(screen.getAllByText('Open module')[1]);
  expect(screen.getByText('Region 1 - Jakarta')).toBeInTheDocument();
  expect(screen.getByText(/2,182 active accounts/)).toBeInTheDocument();
});
