import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { StripeRequirementsList } from './StripeRequirementsList';

describe('StripeRequirementsList', () => {
  it('renders nothing when Stripe needs nothing', () => {
    const { container } = render(
      <StripeRequirementsList due={[]} pastDue={[]} deadline="2026-11-01T00:00:00.000Z" />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('lists each item and marks the past-due ones', () => {
    render(
      <StripeRequirementsList
        due={["The organization's EIN", 'A bank account for payouts']}
        pastDue={['A bank account for payouts']}
        deadline={null}
      />,
    );
    const items = within(
      screen.getByRole('list', { name: 'What Stripe still needs' }),
    ).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual([
      "The organization's EIN",
      'A bank account for payouts (past due)',
    ]);
    expect(screen.getByText('Stripe still needs:')).toBeTruthy();
  });

  it('shows the deadline when it parses and drops it when it does not', () => {
    const { rerender } = render(
      <StripeRequirementsList due={['x']} pastDue={[]} deadline="2026-11-01T12:00:00.000Z" />,
    );
    expect(screen.getByText(/Stripe still needs \(by .+\):/)).toBeTruthy();
    rerender(<StripeRequirementsList due={['x']} pastDue={[]} deadline="not a date" />);
    expect(screen.getByText('Stripe still needs:')).toBeTruthy();
  });
});
