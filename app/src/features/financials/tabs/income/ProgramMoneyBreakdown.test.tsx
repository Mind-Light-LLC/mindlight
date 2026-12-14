import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ProgramMoneyBreakdown from './ProgramMoneyBreakdown';
import type { ProgramCostTx } from '../../utils/programCostSnapshot';

/**
 * Simplified 2026-07-30 from two stacked bars per row plus a legend, to one bar
 * shaded by rank. These cover what actually carries logic: that spend survived the
 * simplification as a figure, that the ramp is read from CSS rather than baked in,
 * and that Unallocated money stays visible and routable.
 */

const tx = (program: string | null, amount: number): ProgramCostTx =>
  ({
    amount,
    transaction_type: 'expense',
    program_area: program,
    transaction_date: '2026-07-01',
  }) as unknown as ProgramCostTx;

describe('ProgramMoneyBreakdown', () => {
  it('says so plainly when nothing is attributed', () => {
    const { getByText } = render(<ProgramMoneyBreakdown />);
    expect(getByText(/No attributed money yet/i)).toBeTruthy();
  });

  it('draws ONE bar per row, not two, and carries no legend', () => {
    const { container, queryByText } = render(
      <ProgramMoneyBreakdown transactions={[tx('Housing', 4000), tx('Meals', 1000)]} />,
    );
    // The old view needed a key to decode two colours per row. One series needs none.
    expect(queryByText('Money in')).toBeNull();
    expect(queryByText('Spend')).toBeNull();
    // Bars are the only elements with a percentage width.
    const bars = [...container.querySelectorAll('span')].filter((el) =>
      /%$/.test((el as HTMLElement).style.width || ''),
    );
    expect(bars.length).toBeGreaterThan(0);
    // One per row, so never two bars for a single program.
    const rows = container.querySelectorAll('[title]');
    expect(bars.length).toBe(rows.length);
  });

  it('shades by rank from the CSS ramp, so the scene can invert it', () => {
    // A hex here would be wrong: the ramp inverts lightness in the evening scene,
    // and an inline literal cannot follow that.
    const { container } = render(
      <ProgramMoneyBreakdown transactions={[tx('Housing', 4000), tx('Meals', 1000)]} />,
    );
    expect(container.innerHTML).toContain('--ml-finance-series-1');
    expect(container.innerHTML).toContain('--ml-finance-series-2');
  });

  it('keeps spend visible as a figure rather than dropping it', () => {
    const { container } = render(<ProgramMoneyBreakdown transactions={[tx('Housing', 4000)]} />);
    // Simplifying the view must not lose the number.
    expect(container.textContent).toMatch(/−\$/);
  });

  it('keeps untagged money visible and routable, never absorbed into a total', () => {
    const onReview = vi.fn();
    const { getByText } = render(
      <ProgramMoneyBreakdown transactions={[tx(null, 2500)]} onReviewUnallocated={onReview} />,
    );
    expect(getByText(/needs tags/i)).toBeTruthy();
    expect(getByText(/Review untagged in the inbox/i)).toBeTruthy();
  });

  it('routes to the attribution inbox on click', async () => {
    const onReview = vi.fn();
    const user = userEvent.setup();
    const { getByText } = render(
      <ProgramMoneyBreakdown transactions={[tx(null, 2500)]} onReviewUnallocated={onReview} />,
    );
    await user.click(getByText(/Review untagged in the inbox/i));
    expect(onReview).toHaveBeenCalledOnce();
  });

  it('offers no inbox link when there is nothing untagged to route', () => {
    const { queryByText } = render(
      <ProgramMoneyBreakdown transactions={[tx('Housing', 4000)]} onReviewUnallocated={vi.fn()} />,
    );
    expect(queryByText(/Review untagged/i)).toBeNull();
  });
});
