import { render, screen, fireEvent } from '@testing-library/react';
import { SampleTab } from './rmSampleTab';

// Made-up rows from scripts/test_sql_source.py: ACC004 came from a property agent, the others from a developer
jest.mock('./rmSampleData', () => require('./testData/onerm.json'));

test('Sample Komisi shows Property Agent Name, Developer Name and Developer Category as separate columns', () => {
  const { container } = render(<SampleTab region="All areas" setRegion={() => {}} regions={['All areas']} />);
  fireEvent.change(screen.getByLabelText('Jenis Sample'), { target: { value: 'commission' } });
  fireEvent.click(screen.getByText('Generate Sample'));
  const lastThree = (row) => [...row.children].slice(-3).map((c) => c.textContent);
  expect(lastThree(container.querySelector('thead tr'))).toEqual(['Property Agent Name', 'Developer Name', 'Developer Category']);
  const rowOf = (account) => screen.getByText(account).closest('tr');
  expect(lastThree(rowOf('ACC004'))).toEqual(['Agent Test', '-', '-']);
  expect(lastThree(rowOf('ACC001'))).toEqual(['-', 'PT Test', 'Developer Tier 1']);
});
