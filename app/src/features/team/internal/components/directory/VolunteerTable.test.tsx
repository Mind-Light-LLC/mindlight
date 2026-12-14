import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import VolunteerTable from './VolunteerTable';
import { VOLUNTEER_PAGE_SIZE, type VolunteerRow } from './volunteerColumns';

const volunteers: VolunteerRow[] = Array.from({ length: 12 }, (_, i) => ({
  id: `v${i + 1}`,
  status: 'active',
  total_hours: i + 1,
  joined_at: `2026-0${(i % 9) + 1}-01`,
  profiles: { full_name: `V${String(i + 1).padStart(2, '0')}` },
}));

const names = () => screen.getAllByText(/^V\d\d$/).map((el) => el.textContent);

describe('VolunteerTable', () => {
  it('pages the roster at the staff page size through the kit', async () => {
    const user = userEvent.setup();
    render(<VolunteerTable filteredVolunteers={volunteers} searchQuery="" />);
    expect(names()).toHaveLength(VOLUNTEER_PAGE_SIZE);
    expect(screen.getByText('Showing 1 to 10 of 12 volunteers')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(names()).toEqual(['V11', 'V12']);
    // The footer keeps counting the whole filtered roster, not the page.
    expect(screen.getByText(/12 volunteers · 78 total hours logged/)).toBeInTheDocument();
  });

  it('sorts by hours from the header and announces it through aria-sort', async () => {
    const user = userEvent.setup();
    render(<VolunteerTable filteredVolunteers={volunteers} searchQuery="" />);
    await user.click(screen.getByRole('button', { name: 'Hours' }));
    expect(names()[0]).toBe('V12');
    const hoursHeader = screen
      .getAllByRole('columnheader')
      .find((h) => h.textContent?.includes('Hours'));
    expect(hoursHeader).toHaveAttribute('aria-sort', 'descending');
    // Logistics tags are placeholders, so that column only labels.
    const tagsHeader = screen
      .getAllByRole('columnheader')
      .find((h) => h.textContent?.includes('Logistics'));
    expect(tagsHeader).not.toHaveAttribute('aria-sort');
  });
});
