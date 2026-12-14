import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import CanWeOperateCard from './CanWeOperateCard';

/** LA Regional Food Bank, audited FY2023. */
const LARFB = {
  balancesKnown: true,
  cashAndEquivalents: 48_782_916,
  donorRestrictedCash: 3_554_810,
  totalExpenses: 255_367_850,
  nonCashExpenses: 196_833_924,
};

describe('CanWeOperateCard', () => {
  it('shows 282 days and the restricted subtraction that produces it', () => {
    render(<CanWeOperateCard {...LARFB} hasExpenseHistory nonCashRevenue={195_290_761} />);
    expect(screen.getByText('282')).toBeTruthy();
    expect(screen.getByText('$48,782,916')).toBeTruthy();
    expect(screen.getByText('-$3,554,810')).toBeTruthy();
    expect(screen.getByText('$45,228,106')).toBeTruthy();
  });

  it('says which non-cash it excluded, so the figure can be argued with', () => {
    render(<CanWeOperateCard {...LARFB} hasExpenseHistory nonCashRevenue={195_290_761} />);
    expect(screen.getByText(/excludes \$196,833,924 non-cash/i)).toBeTruthy();
  });

  it('WITHHOLDS the number when in-kind revenue has no matching expense', () => {
    // Rendering a figure here would show 65 days for an organization that has
    // 282, which is the difference between a board emergency and a healthy
    // reserve. The card must refuse rather than caveat.
    render(
      <CanWeOperateCard
        {...LARFB}
        nonCashExpenses={0}
        hasExpenseHistory
        nonCashRevenue={195_290_761}
      />,
    );
    expect(screen.queryByText('65')).toBeNull();
    expect(screen.getByRole('note').textContent).toMatch(/in-kind expense/i);
  });

  // Intent unchanged, assertion updated 2026-08-25 (R2). The ask used to live in
  // the note's prose ("Connect your books or a bank."); the density collapse
  // moves it into a real button beside a shorter sentence, so the prose match no
  // longer holds while the behaviour it was protecting is stronger.
  it('asks for a connection when there is no expense history at all', () => {
    render(
      <CanWeOperateCard
        cashAndEquivalents={0}
        totalExpenses={0}
        hasExpenseHistory={false}
        balancesKnown={false}
        onConnectBooks={() => {}}
      />,
    );
    expect(screen.getByRole('note').textContent).toMatch(/runway cannot be worked out/i);
    expect(screen.getByRole('button', { name: /connect books or bank/i })).toBeTruthy();
  });

  // STRENGTHENED 2026-08-25 (R2). This asserted the four rows rendered a dash
  // rather than $0, which was the right guarantee while the rows existed. The
  // density collapse removes the rows entirely when nothing is known, so there
  // is no dash to find; the property being protected, that the card never
  // asserts a balance it does not have, now holds because there is no figure at
  // all. The `$0` half of the assertion is kept and is the half that mattered.
  it('does not invent $0 balances before a sync', () => {
    render(
      <CanWeOperateCard
        cashAndEquivalents={0}
        totalExpenses={0}
        hasExpenseHistory={false}
        balancesKnown={false}
        lastSyncedLabel="Not yet synced"
      />,
    );
    const card = screen.getByRole('region', { name: /can we operate/i });
    expect(card.textContent).not.toMatch(/\$0/);
    expect(card.textContent).not.toMatch(/available to operate/i);
  });

  it('still shows the figure for an organization with no in-kind at all', () => {
    render(
      <CanWeOperateCard
        cashAndEquivalents={250_000}
        totalExpenses={1_000_000}
        nonCashExpenses={0}
        hasExpenseHistory
        nonCashRevenue={0}
        balancesKnown
      />,
    );
    expect(screen.getByText('91')).toBeTruthy();
    // No non-cash means no "excludes" caption to explain away.
    expect(screen.queryByText(/excludes/i)).toBeNull();
  });

  it('carries the provenance the design manifest requires', () => {
    render(
      <CanWeOperateCard
        {...LARFB}
        hasExpenseHistory
        nonCashRevenue={195_290_761}
        explainDays={<span data-testid="explain-days" />}
        explainCash={<span data-testid="explain-cash" />}
      />,
    );
    expect(screen.getByTestId('explain-days')).toBeTruthy();
    expect(screen.getByTestId('explain-cash')).toBeTruthy();
  });

  it('keeps pending revenue, which the retired tile used to carry', () => {
    render(
      <CanWeOperateCard
        {...LARFB}
        hasExpenseHistory
        nonCashRevenue={195_290_761}
        pendingRevenue={1_200_000}
      />,
    );
    expect(screen.getByText('+$1,200,000')).toBeTruthy();
  });

  it('says read failure out loud instead of wearing the empty-state face', () => {
    render(
      <CanWeOperateCard
        cashAndEquivalents={0}
        totalExpenses={0}
        nonCashExpenses={0}
        hasExpenseHistory={false}
        nonCashRevenue={0}
        readFailed
      />,
    );
    expect(screen.getByRole('alert').textContent).toMatch(/read failure/i);
  });

  it.each([false, undefined])('withholds days when cash validity is %s', (balancesKnown) => {
    render(
      <CanWeOperateCard
        cashAndEquivalents={0}
        totalExpenses={12000}
        hasExpenseHistory
        balancesKnown={balancesKnown}
        lastSyncedLabel="USD · Balances as of 2026-09-09"
      />,
    );
    expect(screen.queryByText('days cash', { exact: true })).toBeNull();
    expect(screen.getByRole('note').textContent).toMatch(/cash balances are not yet known/i);
    expect(screen.getByText('$1,000', { exact: true })).toBeTruthy();
  });

  it('withholds days after a read fails despite previously known balances', () => {
    render(<CanWeOperateCard {...LARFB} hasExpenseHistory readFailed />);
    expect(screen.queryByText('days cash', { exact: true })).toBeNull();
    expect(screen.getByRole('note').textContent).toMatch(/resolve the read failure/i);
  });

  it('offers the connect door only when absent data is real, never over a failed read', () => {
    const onConnectBooks = vi.fn();
    const { rerender } = render(
      <CanWeOperateCard
        cashAndEquivalents={0}
        totalExpenses={0}
        nonCashExpenses={0}
        hasExpenseHistory={false}
        nonCashRevenue={0}
        onConnectBooks={onConnectBooks}
      />,
    );
    const cta = screen.getByRole('button', { name: /connect books or bank/i });
    fireEvent.click(cta);
    expect(onConnectBooks).toHaveBeenCalledTimes(1);

    rerender(
      <CanWeOperateCard
        cashAndEquivalents={0}
        totalExpenses={0}
        nonCashExpenses={0}
        hasExpenseHistory={false}
        nonCashRevenue={0}
        onConnectBooks={onConnectBooks}
        readFailed
      />,
    );
    expect(screen.queryByRole('button', { name: /connect books or bank/i })).toBeNull();
  });
});

/**
 * Where the provenance trigger lives (2026-09-14). With unknown balances the
 * card used to open with a warning triangle in its title, a second on the cash
 * row and a third on the note, all three saying the same thing. The runway
 * trigger now sits with the sentence that explains the withheld figure, and
 * the title carries it only while there is a figure to explain.
 */
describe('CanWeOperateCard · one place per fact', () => {
  it('keeps the runway provenance beside the figure while it is shown', () => {
    render(
      <CanWeOperateCard
        {...LARFB}
        hasExpenseHistory
        nonCashRevenue={195_290_761}
        explainDays={<span data-testid="explain-days" />}
      />,
    );
    const heading = screen.getByRole('heading', { name: /can we operate/i });
    expect(heading.parentElement).toContainElement(screen.getByTestId('explain-days'));
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('moves it into the withheld-days note when balances are unknown', () => {
    render(
      <CanWeOperateCard
        cashAndEquivalents={0}
        totalExpenses={12000}
        hasExpenseHistory
        balancesKnown={false}
        explainDays={<span data-testid="explain-days" />}
        lastSyncedLabel="USD · Balances as of 2026-09-09"
      />,
    );
    const note = screen.getByRole('note');
    expect(note).toContainElement(screen.getByTestId('explain-days'));
    expect(
      screen.getByRole('heading', { name: /can we operate/i }).parentElement,
    ).not.toContainElement(screen.getByTestId('explain-days'));
    // A balance date for a balance nobody has is noise.
    expect(screen.queryByText(/Balances as of/)).toBeNull();
  });

  it('carries it into the collapsed note too', () => {
    render(
      <CanWeOperateCard
        cashAndEquivalents={0}
        totalExpenses={0}
        hasExpenseHistory={false}
        balancesKnown={false}
        explainDays={<span data-testid="explain-days" />}
      />,
    );
    expect(screen.getByRole('note')).toContainElement(screen.getByTestId('explain-days'));
  });
});

/**
 * Known cash, no burn to divide by (2026-10-12). The card used to show only
 * "Not enough history" here, with the one figure it did know buried in a row.
 * It now leads with what is available to operate.
 */
describe('CanWeOperateCard · always one value when cash is known', () => {
  it('leads with available to operate when burn is zero', () => {
    render(
      <CanWeOperateCard
        cashAndEquivalents={29_575}
        donorRestrictedCash={11_050}
        totalExpenses={0}
        hasExpenseHistory
        balancesKnown
      />,
    );
    const note = screen.getByRole('note');
    expect(note.textContent).toContain('$18,525');
    expect(note.textContent).toMatch(/available to operate/i);
    expect(note.textContent).not.toMatch(/not enough history/i);
    expect(screen.queryByText('days cash', { exact: true })).toBeNull();
  });

  it('shows no headline figure while balances are unknown', () => {
    render(
      <CanWeOperateCard
        cashAndEquivalents={0}
        totalExpenses={12000}
        hasExpenseHistory
        balancesKnown={false}
      />,
    );
    expect(screen.getByRole('note').textContent).not.toMatch(/available to operate/i);
  });

  it('draws restricted against unrestricted on a single bar with the denominator and funds link', () => {
    const onOpenFunds = vi.fn();
    render(
      <CanWeOperateCard
        cashAndEquivalents={324_200}
        donorRestrictedCash={140_000}
        totalExpenses={540_000}
        hasExpenseHistory
        balancesKnown
        restrictedGrantCount={3}
        onOpenFunds={onOpenFunds}
      />,
    );
    const bar = screen.getByTestId('operate-restriction-bar');
    expect(bar.textContent).toContain('Unrestricted $184,200');
    expect(bar.textContent).toContain('Restricted $140,000');
    expect(bar.textContent).toContain('Of $324,200 cash and equivalents.');
    expect(bar.textContent).toContain('Restricted funds are held across 3 funds.');
    fireEvent.click(screen.getByRole('button', { name: /see fund balances/i }));
    expect(onOpenFunds).toHaveBeenCalledTimes(1);
  });
});
