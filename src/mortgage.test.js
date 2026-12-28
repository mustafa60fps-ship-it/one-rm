import { render, screen, fireEvent } from '@testing-library/react';
import App from './App';

// Made-up rows from scripts/test_sql_source.py
jest.mock('./kprData', () => ({ __esModule: true, default: require('./testData/mortgage.json') }));

test('Mortgage pages show the loaded figures, and "Not in data" where the source has none', () => {
  render(<App />);
  fireEvent.click(screen.getAllByText('Open module')[2]);
  expect(screen.getByText('3 open accounts')).toBeInTheDocument();
  fireEvent.click(screen.getAllByText(/Open dashboard/)[0]);
  expect(screen.getByText(/Source: TestDB.dbo.vw_Mortgage/)).toBeInTheDocument();
  ['Collection monitoring', 'Performance (slide view)'].forEach((t) => {
    fireEvent.click(screen.getByText(t));
    expect(screen.getAllByText(/Not in data/).length).toBeGreaterThan(0);
  });
});
