import { render, screen, fireEvent } from '@testing-library/react';
import App from './App';

test('shows the main menu and opens the CA Platform module', () => {
  render(<App />);
  expect(screen.getByText(/One workspace. Three analytical views./i)).toBeInTheDocument();
  fireEvent.click(screen.getAllByText('Open module')[0]);
  expect(screen.getByText(/Executive portfolio view/i)).toBeInTheDocument();
});
