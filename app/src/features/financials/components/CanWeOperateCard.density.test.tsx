import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import CanWeOperateCard from './CanWeOperateCard';

/**
 * R2 density contract: delete rather than shrink.
 *
 * With no balances and no expense history, the four-row table below the headline
 * reads as a dash on every row, and the card spends roughly 245px at 1364x900
 * telling the reader we know nothing. These pin the collapse, and pin that it
 * does NOT happen as soon as any one fact is real.
 */

const base = {
  cashAndEquivalents: 0,
  donorRestrictedCash: 0,
  totalExpenses: 0,
  nonCashExpenses: 0,
  nonCashRevenue: 0,
  pendingRevenue: 0,
  lastSyncedLabel: 'Not yet synced',
};

describe('CanWeOperateCard · density', () => {
  it('collapses to one line and a door when nothing is known', () => {
    render(
      <CanWeOperateCard
        {...base}
        hasExpenseHistory={false}
        balancesKnown={false}
        onConnectBooks={vi.fn()}
      />,
    );
    expect(screen.getByText(/no balances or spending recorded yet/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /connect books or bank/i })).toBeTruthy();
    // The table is what the collapse removes.
    expect(screen.queryByText('Cash and equivalents')).toBeNull();
    expect(screen.queryByText('Available to operate')).toBeNull();
  });

  it('keeps the table once an expense history exists, even with no balances', () => {
    // Burn is a real figure for an org that recorded spend by hand but has
    // linked no bank, so `known` alone must not drive the collapse.
    render(<CanWeOperateCard {...base} hasExpenseHistory balancesKnown={false} />);
    expect(screen.getByText('Cash and equivalents')).toBeTruthy();
    expect(screen.getByText('Cash burn, monthly')).toBeTruthy();
    expect(screen.queryByText(/no balances or spending recorded yet/i)).toBeNull();
  });

  it('keeps the table once balances are known', () => {
    render(
      <CanWeOperateCard
        {...base}
        cashAndEquivalents={4200}
        hasExpenseHistory={false}
        balancesKnown
      />,
    );
    expect(screen.getByText('Cash and equivalents')).toBeTruthy();
    expect(screen.queryByText(/no balances or spending recorded yet/i)).toBeNull();
  });

  it('offers no connect button when the read itself failed', () => {
    // A failed read is not an empty account, and "connect something" is the
    // wrong instruction for it.
    render(
      <CanWeOperateCard
        {...base}
        hasExpenseHistory={false}
        balancesKnown={false}
        readFailed
        onConnectBooks={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: /connect books or bank/i })).toBeNull();
  });
});
