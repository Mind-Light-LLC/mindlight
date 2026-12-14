import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { WhyNowStrip } from './WhyNowStrip';
import type { WhyNowFact, WhyNowSuggestion } from './types';

const FACTS: WhyNowFact[] = [
  { id: 'programs', label: 'active programs', value: '4' },
  { id: 'raised', label: 'raised this year', value: '$42,000' },
];

const SUGGESTIONS: WhyNowSuggestion[] = [
  { id: 'food-pantry', label: 'Food Pantry' },
  { id: 'community-kitchen', label: 'Community Kitchen' },
  { id: 'mobile-health', label: 'Mobile Health Clinic' },
  { id: 'senior-rides', label: 'Senior Rides' },
];

describe('WhyNowStrip', () => {
  it('renders the real facts', () => {
    render(<WhyNowStrip facts={FACTS} />);
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('active programs')).toBeInTheDocument();
    expect(screen.getByText('$42,000')).toBeInTheDocument();
  });

  it('caps suggestions at three and fires the prefill callback on click', () => {
    const onSelect = vi.fn();
    render(<WhyNowStrip facts={FACTS} suggestions={SUGGESTIONS} onSelectSuggestion={onSelect} />);
    const chips = screen.getAllByRole('button');
    expect(chips).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Food Pantry' }));
    expect(onSelect).toHaveBeenCalledWith(SUGGESTIONS[0]);
    expect(screen.queryByRole('button', { name: 'Senior Rides' })).not.toBeInTheDocument();
  });

  it('renders nothing (no placeholder) when there are no facts', () => {
    const { container } = render(
      <WhyNowStrip facts={[]} suggestions={SUGGESTIONS} onSelectSuggestion={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId('why-now-strip')).not.toBeInTheDocument();
  });
});
