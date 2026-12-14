import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import BeneficiaryTable, { type BeneficiaryTableProps } from './BeneficiaryTable';
import type { Beneficiary } from '../hooks/useBeneficiaries';

const people: Beneficiary[] = Array.from({ length: 30 }, (_, i) => ({
  id: `b${i + 1}`,
  first_name: `B${String(i + 1).padStart(2, '0')}`,
  status: i % 3 === 0 ? 'graduated' : 'active',
  enrollment_date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(),
}));

const names = () => screen.getAllByText(/^B\d\d/).map((el) => el.textContent?.trim());

const renderTable = (rows = people, overrides: Partial<BeneficiaryTableProps> = {}) =>
  render(
    <BeneficiaryTable
      filtered={rows}
      loading={false}
      error={null}
      canAddBeneficiaries={false}
      handleRemove={vi.fn()}
      {...overrides}
    />,
  );

describe('BeneficiaryTable', () => {
  it('pages the roster through the kit and keeps the rows in a table', async () => {
    const user = userEvent.setup();
    renderTable();
    expect(names()).toHaveLength(25);
    expect(screen.getByText('Showing 1 to 25 of 30 beneficiaries')).toBeInTheDocument();
    expect(document.querySelectorAll('table tbody tr')).toHaveLength(25);
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(names()).toEqual(['B26', 'B27', 'B28', 'B29', 'B30']);
  });

  it('sorts by enrolment date newest-first on the first click, then flips', async () => {
    const user = userEvent.setup();
    renderTable();
    await user.click(screen.getByRole('button', { name: 'Enrolled' }));
    expect(names()[0]).toBe('B30');
    const enrolled = screen
      .getAllByRole('columnheader')
      .find((h) => h.textContent?.includes('Enrolled'));
    expect(enrolled).toHaveAttribute('aria-sort', 'descending');
    await user.click(screen.getByRole('button', { name: 'Enrolled' }));
    expect(names()[0]).toBe('B01');
    // Phone only labels; there is no button to sort it by.
    expect(screen.queryByRole('button', { name: 'Phone' })).toBeNull();
  });

  it('keeps the empty and error states ahead of the list', () => {
    const { rerender } = renderTable([]);
    expect(screen.getByText('No beneficiaries found')).toBeInTheDocument();
    rerender(
      <BeneficiaryTable
        filtered={[]}
        loading={false}
        error="Could not load"
        canAddBeneficiaries={false}
        handleRemove={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load');
  });

  it('renders ListRow cards in rows layout with case selection and non-propagating remove action', async () => {
    const user = userEvent.setup();
    const onSelectBeneficiary = vi.fn();
    const handleRemove = vi.fn();
    const sample: Beneficiary[] = [
      {
        id: 'b-asha',
        first_name: 'Asha',
        last_name: 'Patel',
        email: 'asha@example.org',
        city: 'Oakland',
        state: 'CA',
        status: 'active',
        programs: ['Food Pantry'],
        enrollment_date: '2026-03-15T00:00:00.000Z',
      },
    ];

    renderTable(sample, {
      layout: 'rows',
      canAddBeneficiaries: true,
      handleRemove,
      onSelectBeneficiary,
    });

    expect(screen.getByText('Food Pantry')).toBeInTheDocument();
    expect(screen.getByText('Oakland, CA')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('active');

    await user.click(screen.getByRole('button', { name: 'Remove Asha Patel from roster' }));
    expect(handleRemove).toHaveBeenCalledWith('b-asha');
    expect(onSelectBeneficiary).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Open case for Asha Patel' }));
    expect(onSelectBeneficiary).toHaveBeenCalledWith(sample[0]);
  });
});
