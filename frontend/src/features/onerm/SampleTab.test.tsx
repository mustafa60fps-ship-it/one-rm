import { beforeAll, expect, test } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SampleTab } from './SampleTab';
import { setOneRm } from './data';
import oneRm from '../../test/onerm.json';

// Made-up rows from backend/tests/test_sql_source.py: ACC004 came from a property agent, the others from a developer
beforeAll(() => setOneRm(oneRm as never));

test('Sample Komisi shows Property Agent Name, Developer Name and Developer Category as separate columns', () => {
  const { container } = render(<SampleTab region="All areas" setRegion={() => {}} regions={['All areas']} />);
  fireEvent.change(screen.getByLabelText('Jenis Sample'), { target: { value: 'commission' } });
  fireEvent.click(screen.getByText('Generate Sample'));
  const lastThree = (row: Element | null) => [...(row?.children ?? [])].slice(-3).map((c) => c.textContent);
  expect(lastThree(container.querySelector('thead tr'))).toEqual(['Property Agent Name', 'Developer Name', 'Developer Category']);
  const rowOf = (account: string) => screen.getByText(account).closest('tr');
  expect(lastThree(rowOf('ACC004'))).toEqual(['Agent Test', '-', '-']);
  expect(lastThree(rowOf('ACC001'))).toEqual(['-', 'PT Test', 'Developer Tier 1']);
});
