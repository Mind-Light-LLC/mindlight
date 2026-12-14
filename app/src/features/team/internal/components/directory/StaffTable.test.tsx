import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import StaffTable from './StaffTable';
import { STAFF_PAGE_SIZE } from './staffColumns';

// The card modal reads auth and workspace contexts; the roster under test never opens it.
vi.mock('./EmployeeCardModal', () => ({ default: () => null }));

const staff = Array.from({ length: 12 }, (_, i) => ({
  id: `s${i + 1}`,
  role: i % 3 === 0 ? 'director' : 'staff',
  status: 'active',
  profile_id: `p${i + 1}`,
  department: `Dept ${String.fromCharCode(65 + (i % 4))}`,
  joined_at: `2026-0${(i % 9) + 1}-01`,
  profiles: {
    full_name: `S${String(i + 1).padStart(2, '0')}`,
    phone_verified_at: i === 0 ? '2026-09-01T10:00:00Z' : null,
  },
}));

const names = () => screen.getAllByText(/^S\d\d$/).map((el) => el.textContent);

describe('StaffTable', () => {
  it('pages the roster through the kit instead of a hand-rolled slice', async () => {
    const user = userEvent.setup();
    render(
      <StaffTable
        filteredStaff={staff}
        isOwner
        canManageWorkspaceAccess
        searchQuery=""
        onRefresh={vi.fn()}
      />,
    );
    expect(names()).toHaveLength(STAFF_PAGE_SIZE);
    expect(screen.getByText('Showing 1 to 10 of 12 people')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(names()).toEqual(['S11', 'S12']);
    // The footer keeps counting the whole roster, not the page.
    expect(screen.getByText('12 staff members')).toBeInTheDocument();
  });

  it('sorts by name from the header, which it never could, and announces it through aria-sort', async () => {
    const user = userEvent.setup();
    render(
      <StaffTable
        filteredStaff={staff}
        isOwner={false}
        canManageWorkspaceAccess={false}
        searchQuery=""
        onRefresh={vi.fn()}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Name' }));
    await user.click(screen.getByRole('button', { name: 'Name' }));
    expect(names()[0]).toBe('S12');
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    // Workspace is an action cell, so it only labels; Admin is owner-only and absent here.
    expect(screen.getByRole('columnheader', { name: 'Workspace' })).not.toHaveAttribute(
      'aria-sort',
    );
    expect(screen.queryByRole('columnheader', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('renders Board 13 May approve and Phil on iMessage columns honestly', () => {
    render(
      <StaffTable
        filteredStaff={staff.slice(0, 2)}
        isOwner={false}
        canManageWorkspaceAccess={false}
        searchQuery=""
        onRefresh={vi.fn()}
      />,
    );
    expect(screen.getByRole('columnheader', { name: 'May approve' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Phil on iMessage' })).toBeInTheDocument();
    expect(screen.getByText('Dept A drafts only')).toBeInTheDocument();
    expect(screen.getByText('Verified iPhone')).toBeInTheDocument();
    expect(screen.getByText('Not on file')).toBeInTheDocument();
  });
});
