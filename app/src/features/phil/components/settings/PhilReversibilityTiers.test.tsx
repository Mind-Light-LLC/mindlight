import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PhilReversibilityTiers } from './PhilReversibilityTiers';

describe('PhilReversibilityTiers', () => {
  it('renders the four tiers with counts from the manifest and points at the control', () => {
    render(<PhilReversibilityTiers />);
    expect(screen.getByTestId('phil-reversibility-tiers')).toHaveTextContent('Settings, then Team');
    for (const tier of ['read', 'draft', 'ledger', 'never']) {
      expect(screen.getByTestId(`phil-reversibility-tier-${tier}`)).toHaveTextContent(
        /\d+ actions?/,
      );
    }
    expect(screen.getByTestId('phil-reversibility-tier-ledger')).toHaveTextContent('named person');
  });

  it('expands one tier at a time to list its actions', () => {
    render(<PhilReversibilityTiers />);
    const ledger = screen.getByTestId('phil-reversibility-tier-ledger');
    fireEvent.click(ledger.querySelector('button')!);
    expect(screen.getByTestId('phil-reversibility-tier-list')).toHaveTextContent(
      'Expense categorize',
    );
    expect(screen.getByTestId('phil-reversibility-tier-list')).toHaveTextContent(
      'financials / spending',
    );
    const never = screen.getByTestId('phil-reversibility-tier-never');
    fireEvent.click(never.querySelector('button')!);
    expect(screen.getAllByTestId('phil-reversibility-tier-list')).toHaveLength(1);
    expect(screen.getByTestId('phil-reversibility-tier-list')).toHaveTextContent(
      'Settings billing change',
    );
  });

  it('has no control: nothing persists and no input is rendered', () => {
    const { container } = render(<PhilReversibilityTiers />);
    expect(container.querySelectorAll('input, select, textarea')).toHaveLength(0);
  });
});
