import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import type { DataListState } from '@components/ui/dataList';

import CRMTable from './CRMTable';
import type { DirectoryDonorRow, DonorSortKey } from './crmColumns';

const donor = (over = {}) => ({
  id: 'd-1',
  name: 'Marcus Bell',
  email: 'marcus@example.org',
  totalGiven: 1250,
  giftCount: 3,
  lastGift: '2026-06-01T00:00:00Z',
  orgName: '',
  affinity: { tierConfig: { label: 'Champion', color: '#9B59B6', icon: 'crown' } },
  sources: ['mindlight'],
  ...over,
});

/** The parent owns `useDataList`; the table only draws what it hands over. */
const makeList = (
  rows: DirectoryDonorRow[],
  over: Partial<DataListState<DirectoryDonorRow, DonorSortKey>> = {},
): DataListState<DirectoryDonorRow, DonorSortKey> => ({
  rows,
  all: rows,
  page: 0,
  totalPages: 1,
  rangeStart: rows.length ? 1 : 0,
  rangeEnd: rows.length,
  total: rows.length,
  sort: { by: 'total', dir: 'desc' },
  onToggleSort: vi.fn(),
  query: '',
  setQuery: vi.fn(),
  onPrev: vi.fn(),
  onNext: vi.fn(),
  setPage: vi.fn(),
  ...over,
});

const baseProps = {
  list: makeList([donor()]),
  searchQuery: '',
  sourceFilter: 'all',
  setSelectedDonor: vi.fn(),
};

describe('CRMTable, the donor directory list', () => {
  it('renders the stencil hierarchy: name + engagement tier primary, total given value anchor, last-gift caption', () => {
    render(<CRMTable {...baseProps} />);

    expect(screen.getByText('Marcus Bell')).toBeInTheDocument();
    // Engagement tier was computed but hidden before the pass.
    expect(screen.getByText('Champion')).toBeInTheDocument();
    // Right-aligned value anchor.
    expect(screen.getByText('$1,250')).toBeInTheDocument();
    // Tertiary caption (gift count + last-gift date).
    expect(screen.getByText(/3 gifts/)).toBeInTheDocument();
    // Email/phone/location left the row for the profile panel.
    expect(screen.queryByText('marcus@example.org')).not.toBeInTheDocument();
  });

  it('shows sort affordance at rest on every sortable header', () => {
    render(<CRMTable {...baseProps} />);
    // aria-sort lives on the columnheader, where ARIA puts it (the kit
    // DataListHeader, 2026-09-02); the button inside is the affordance.
    const headers = ['Donor', 'Last gift', 'Total given'].map((label) =>
      screen.getByRole('columnheader', { name: label }),
    );
    // Inactive headers still carry an aria-sort of none (affordance at rest);
    // the active column reports its direction.
    expect(headers[0]).toHaveAttribute('aria-sort', 'none');
    expect(headers[1]).toHaveAttribute('aria-sort', 'none');
    expect(headers[2]).toHaveAttribute('aria-sort', 'descending');
  });

  it('sorts via the header buttons', () => {
    const onToggleSort = vi.fn();
    render(<CRMTable {...baseProps} list={makeList([donor()], { onToggleSort })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Donor' }));
    expect(onToggleSort).toHaveBeenCalledWith('name');
  });

  it('opens the donor on row click (rows are visibly clickable GlassListRows)', () => {
    const setSelectedDonor = vi.fn();
    render(<CRMTable {...baseProps} setSelectedDonor={setSelectedDonor} />);
    fireEvent.click(screen.getByTestId('donor-row'));
    expect(setSelectedDonor).toHaveBeenCalledTimes(1);
  });

  it('renders the pager only when the model has more than one page', () => {
    render(
      <CRMTable
        {...baseProps}
        list={makeList([donor()], { totalPages: 3, total: 60, rangeStart: 1, rangeEnd: 25 })}
      />,
    );
    expect(screen.getByText('Showing 1 to 25 of 60 donors')).toBeInTheDocument();
  });

  it('renders skeleton rows while loading, never the empty message', () => {
    render(<CRMTable {...baseProps} list={makeList([])} loading />);
    expect(screen.getAllByTestId('donor-row-skeleton').length).toBeGreaterThan(0);
    expect(screen.queryByText(/No donor data yet/)).not.toBeInTheDocument();
  });

  it('shows the confirmed-empty message only after loading resolves', () => {
    render(<CRMTable {...baseProps} list={makeList([])} />);
    expect(screen.getByText(/No donor data yet/)).toBeInTheDocument();
  });
});
