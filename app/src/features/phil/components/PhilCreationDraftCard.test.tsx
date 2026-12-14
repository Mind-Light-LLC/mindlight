import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { PhilCreationDraftCard } from './PhilCreationDraftCard';
import type { PhilDraftDisplay } from './philAskFirstDraft';

const DISPLAY: PhilDraftDisplay = {
  capability: 'event-create',
  title: 'Donor Appreciation Brunch',
  fields: [
    { key: 'kind', label: 'Kind', value: 'Donor appreciation', state: 'filled', source: null },
    { key: 'date', label: 'Date', value: 'Sat, Feb 20', state: 'filled', source: 'your message' },
    { key: 'start', label: 'Start time', value: null, state: 'asking', source: null },
    { key: 'place', label: 'Place', value: null, state: 'empty', source: null },
    { key: 'budget', label: 'Budget', value: '$1,850', state: 'suggested', source: 'last year' },
  ],
};

describe('PhilCreationDraftCard', () => {
  it('shows every field in its state with a filled count', () => {
    render(<PhilCreationDraftCard draft={DISPLAY} />);
    const card = screen.getByRole('region', { name: 'Draft: Donor Appreciation Brunch' });
    expect(within(card).getByText('Draft, not saved yet')).toBeInTheDocument();
    expect(within(card).getByText('2 of 5 filled')).toBeInTheDocument();
    const date = screen.getByTestId('phil-draft-field-date');
    expect(within(date).getByText('Sat, Feb 20')).toBeInTheDocument();
    expect(within(date).getByText('from your message')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('phil-draft-field-start')).getByText('Asking now'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('phil-draft-field-place')).getByText('Not set yet'),
    ).toBeInTheDocument();
    const budget = screen.getByTestId('phil-draft-field-budget');
    expect(budget).toHaveAttribute('data-state', 'suggested');
    expect(within(budget).getByText('Suggested')).toBeInTheDocument();
  });
});
