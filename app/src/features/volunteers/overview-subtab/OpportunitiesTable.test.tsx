import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import OpportunitiesTable from './OpportunitiesTable';
import type { OpportunityRow } from './opportunitiesColumns';

const opps: OpportunityRow[] = [
  {
    id: 'o1',
    title: 'Pantry shift',
    start_date: '2026-09-20',
    volunteers_filled: 2,
    volunteers_needed: 4,
  },
  {
    id: 'o2',
    title: 'Beach cleanup',
    start_date: '2026-09-05',
    volunteers_filled: 6,
    volunteers_needed: 6,
  },
  {
    id: 'o3',
    title: 'Tutoring',
    start_date: '2026-09-12',
    volunteers_filled: 0,
    volunteers_needed: 3,
  },
];

const titles = () =>
  screen.getAllByText(/Pantry shift|Beach cleanup|Tutoring/).map((el) => el.textContent);

describe('OpportunitiesTable', () => {
  it('sorts by next date from the kit header and flips on a second click', async () => {
    const user = userEvent.setup();
    render(
      <OpportunitiesTable
        loading={false}
        filteredOpps={opps}
        searchQuery=""
        setSearchQuery={vi.fn()}
        onCreate={vi.fn()}
      />,
    );
    expect(titles()).toEqual(['Pantry shift', 'Beach cleanup', 'Tutoring']);
    await user.click(screen.getByRole('button', { name: 'Next Date' }));
    expect(titles()).toEqual(['Beach cleanup', 'Tutoring', 'Pantry shift']);
    const header = screen
      .getAllByRole('columnheader')
      .find((h) => h.textContent?.includes('Next Date'));
    expect(header).toHaveAttribute('aria-sort', 'ascending');
    await user.click(screen.getByRole('button', { name: 'Next Date' }));
    expect(titles()).toEqual(['Pantry shift', 'Tutoring', 'Beach cleanup']);
  });

  it('sorts fullest-first on the fill column and keeps the toolbar and footer', async () => {
    const user = userEvent.setup();
    render(
      <OpportunitiesTable
        loading={false}
        filteredOpps={opps}
        searchQuery=""
        setSearchQuery={vi.fn()}
        onCreate={vi.fn()}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Filled Needs' }));
    expect(titles()).toEqual(['Beach cleanup', 'Pantry shift', 'Tutoring']);
    expect(screen.getByPlaceholderText('Search Opportunities')).toBeInTheDocument();
    expect(screen.getByText('Showing 3 entries')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).toBeNull();
  });
});
