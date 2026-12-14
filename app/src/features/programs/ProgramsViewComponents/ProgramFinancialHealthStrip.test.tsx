import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProgramFinancialHealthStrip } from './ProgramFinancialHealthStrip';

describe('ProgramFinancialHealthStrip', () => {
  it('renders the health pill and formatted money/spend/net/coverage', () => {
    render(
      <ProgramFinancialHealthStrip
        financials={{ moneyIn: 84200, spend: 61800, budget: 90000, coverage: 78, health: 'good' }}
      />,
    );
    expect(screen.getByText('On track')).toBeTruthy();
    expect(screen.getByText('$84k')).toBeTruthy(); // money in
    expect(screen.getByText('$22k')).toBeTruthy(); // net = moneyIn - spend
    expect(screen.getByText('78%')).toBeTruthy(); // coverage
    expect(screen.getByText('budget $90k')).toBeTruthy();
  });

  it('degrades honestly when signals are missing (no invented numbers)', () => {
    render(
      <ProgramFinancialHealthStrip
        financials={{ moneyIn: null, spend: null, budget: null, coverage: null, health: 'unknown' }}
      />,
    );
    expect(screen.getByText('No finance data')).toBeTruthy();
    // spend renders as an em-dash; no coverage/budget rows.
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Grant coverage/)).toBeNull();
    expect(screen.queryByText(/budget/)).toBeNull();
  });

  it('marks an over-budget program at risk with a negative net', () => {
    render(
      <ProgramFinancialHealthStrip
        financials={{ moneyIn: 21800, spend: 39400, budget: 35000, coverage: 22, health: 'risk' }}
      />,
    );
    expect(screen.getByText('At risk')).toBeTruthy();
    expect(screen.getByText('−$18k')).toBeTruthy(); // net 21800 - 39400
  });
});
