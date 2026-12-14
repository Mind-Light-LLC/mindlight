import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import FilterPanel from './FilterPanel';
import { DEFAULT_FILTERS } from './constants';

describe('FilterPanel (Board 29)', () => {
  it('renders the natural-language prompt, live match count and reachable rule builder', () => {
    const saveSegment = vi.fn();
    render(
      <FilterPanel
        filters={{ ...DEFAULT_FILTERS, amountRange: [1000, Infinity] }}
        setFilters={vi.fn()}
        allSources={['stripe']}
        isFiltered={true}
        resetFilters={vi.fn()}
        toggleArrayFilter={vi.fn()}
        expandedSection={null}
        setExpandedSection={vi.fn()}
        segmentName="Major supporters"
        setSegmentName={vi.fn()}
        saveSegment={saveSegment}
        exportCSV={vi.fn()}
        matchCount={4}
      />,
    );

    expect(screen.getByText('4 people match')).toBeInTheDocument();
    expect(screen.getByText(/Gave \$1,000 or more, ever/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save segment' }));
    expect(saveSegment).toHaveBeenCalledTimes(1);
  });
});
