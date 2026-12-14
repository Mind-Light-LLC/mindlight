import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@components/ui/Toast';
import { CanonicalStencilBody, type CanonicalStencilSpec } from './canonicalStencilBodies';

const LEDGER_SPEC: CanonicalStencilSpec = {
  stencil: 'ledger',
  page: 'programs',
  primary: { figure: '214 enrolled', label: 'Active participants', status: 'Verified' },
  secondary: [{ label: 'Programs', value: '4 active' }],
  filters: ['All records', 'Needs review'],
  columns: ['Program', 'Lead', 'Enrolled', 'Status'],
  rows: [
    {
      cells: ['Food Pantry', 'Ana Ruiz', '120', 'Active'],
      selected: true,
      hopPage: 'grants',
      hopCardKey: 'awards',
    },
    {
      cells: ['Youth Mentoring', 'Ben Okafor', '94', 'Active'],
    },
  ],
};

const PIPELINE_SPEC: CanonicalStencilSpec = {
  stencil: 'pipeline',
  page: 'grants',
  primary: { figure: '$420K', label: 'Active pipeline', status: '2 waiting' },
  secondary: [],
  stages: [
    { label: 'Drafting', count: 3, amount: '$150K' },
    { label: 'Approval', count: 2, amount: '$270K', current: true },
  ],
  decisions: [
    {
      title: 'Release CA Youth Grant Packet',
      meta: 'Requires Executive Director sign-off',
      before: 'Staged in review',
      after: 'Ready for portal submission',
      cta: 'Approve submission',
    },
  ],
};

describe('CanonicalStencilBody', () => {
  it('filters ledger rows by search query, toggles filter pills, and triggers cross-workspace hop', () => {
    const onHopCard = vi.fn();
    render(
      <ToastProvider>
        <CanonicalStencilBody spec={LEDGER_SPEC} onHopCard={onHopCard} />
      </ToastProvider>,
    );

    const reviewFilter = screen.getByRole('button', { name: 'Needs review' });
    fireEvent.click(reviewFilter);
    expect(reviewFilter).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByText('Food Pantry'));
    expect(onHopCard).toHaveBeenCalledWith('grants', 'awards');

    const search = screen.getByRole('searchbox', { name: 'Search records' });
    fireEvent.change(search, { target: { value: 'Mentoring' } });
    expect(screen.queryByText('Food Pantry')).toBeNull();
    expect(screen.getByText('Youth Mentoring')).toBeInTheDocument();
  });

  it('renders pipeline stages and gates decision approval buttons on readOnly', () => {
    const { rerender } = render(
      <ToastProvider>
        <CanonicalStencilBody spec={PIPELINE_SPEC} readOnly={false} />
      </ToastProvider>,
    );

    expect(screen.getByText('Release CA Youth Grant Packet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approve submission' }));

    rerender(
      <ToastProvider>
        <CanonicalStencilBody spec={PIPELINE_SPEC} readOnly={true} />
      </ToastProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Approve submission' })).toBeNull();
  });
});
