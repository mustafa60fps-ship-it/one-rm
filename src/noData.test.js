import { render, screen, fireEvent } from '@testing-library/react';
import App from './App';

// Empty as in a fresh copy, whatever the build scripts have written since
jest.mock('./rmRegionData', () => ({ ONERM: { rows: 0, regions: [], erWithResults: [], notInSource: [] } }));
jest.mock('./kprData', () => ({ __esModule: true, default: { asOf: null, source: null, rows: 0, regions: ['All regions'], views: {} } }));

test('One RM and Mortgage say there is no data instead of crashing or showing figures', () => {
  render(<App />);
  fireEvent.click(screen.getAllByText('Open module')[1]);
  expect(screen.getByText('No data yet')).toBeInTheDocument();
  fireEvent.click(screen.getByText(/Back to main menu/));
  fireEvent.click(screen.getAllByText('Open module')[2]);
  expect(screen.getByText('No data yet')).toBeInTheDocument(); // Mortgage product card
  fireEvent.click(screen.getAllByText(/Open dashboard/)[0]);
  expect(screen.getByText(/Connect SQL Server/)).toBeInTheDocument();
});
