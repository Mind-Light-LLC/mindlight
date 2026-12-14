import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertZeroBubbleOverflow } from '@features/widgets';
import { programsPageFixture } from '../../data/programsPageFixture';
import { drawExpanded, STRESS_PROGRAM_NAME } from '../expandedTestHarness';

vi.mock('@lib/dashboardNavigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@lib/dashboardNavigation')>()),
  dispatchDashboardTabNavigation: vi.fn(),
}));

import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { borrowedBudgetsCard } from './borrowedBudgetsCard';

afterEach(() => {
  vi.clearAllMocks();
});

describe('borrowedBudgetsCard expanded stencil', () => {
  it('declares stencil + expanded without Popup or Face', () => {
    expect(borrowedBudgetsCard.stencil?.kind).toBe('chart');
    expect(borrowedBudgetsCard.expanded?.kind).toBe('graph-explorer');
    expect(borrowedBudgetsCard.expanded?.shape).toBe('wide');
    expect('Popup' in borrowedBudgetsCard).toBe(false);
    expect('Face' in borrowedBudgetsCard).toBe(false);
  });

  it('renders real program budgets and navigates to Finances on action', () => {
    const collapse = vi.fn();
    const data = programsPageFixture({
      programs: [
        { id: 'p-1', name: 'Food Pantry', status: 'active', budget: 100000 },
        { id: 'p-2', name: 'Youth Mentoring', status: 'active', budget: 50000 },
      ],
      financials: {
        'p-1': { budget: 100000, spend: 112000, moneyIn: 90000, coverage: 80, health: 'watch' },
        'p-2': { budget: 50000, spend: 22000, moneyIn: 40000, coverage: 60, health: 'healthy' },
      },
    });
    const { container } = drawExpanded(borrowedBudgetsCard, data, { collapse });
    expect(screen.getByText('Program budgets')).toBeInTheDocument();
    expect(screen.getByText('1 over plan')).toBeInTheDocument();
    assertZeroBubbleOverflow(container);

    fireEvent.click(screen.getByRole('button', { name: 'Open Finances' }));
    expect(collapse).toHaveBeenCalledTimes(1);
    expect(dispatchDashboardTabNavigation).toHaveBeenCalledWith(
      'financials:budgets',
      'Open Finances',
    );
  });

  it('passes zero-bubble-overflow under stress program names and large figures', () => {
    const data = programsPageFixture({
      programs: [{ id: 'p-stress', name: STRESS_PROGRAM_NAME, status: 'active', budget: 12450000 }],
      financials: {
        'p-stress': {
          budget: 12450000,
          spend: 9820000,
          moneyIn: 11000000,
          coverage: 92,
          health: 'healthy',
        },
      },
    });
    const { container } = drawExpanded(borrowedBudgetsCard, data);
    assertZeroBubbleOverflow(container);
  });

  it('aggregates to a single summary bar at summary visibility', () => {
    const data = programsPageFixture({
      programs: [{ id: 'p-1', name: 'Confidential Shelter', status: 'active', budget: 80000 }],
      financials: {
        'p-1': { budget: 80000, spend: 40000, moneyIn: 60000, coverage: 50, health: 'healthy' },
      },
    });
    const { container } = drawExpanded(borrowedBudgetsCard, data, { visibility: 'summary' });
    expect(screen.queryByText('Confidential Shelter')).toBeNull();
    expect(screen.getAllByText('All programs').length).toBeGreaterThanOrEqual(2);
    assertZeroBubbleOverflow(container);
  });
});
