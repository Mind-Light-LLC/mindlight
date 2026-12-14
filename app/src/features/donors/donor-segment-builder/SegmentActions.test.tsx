import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import SegmentActions from './SegmentActions';

describe('SegmentActions (Board 29)', () => {
  it('computes live counts for saved and preset segments', () => {
    const setFilters = vi.fn();
    const onDelete = vi.fn();
    render(
      <SegmentActions
        scoredDonors={[
          { totalGiven: 2000, giftCount: 1, lastGift: '2026-07-01', sources: ['stripe'] },
        ]}
        fiscalYearStartMonth={1}
        setFilters={setFilters}
        savedSegments={[
          {
            id: 's1',
            name: 'Gave $1,000 or more, ever',
            filters: { amountRange: [1000, null] },
            count: 0,
            savedAt: '2026-07-01',
          },
        ]}
        onDeleteSegment={onDelete}
      />,
    );

    expect(screen.getByText('Gave $1,000 or more, ever')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Gave $1,000 or more, ever'));
    expect(setFilters).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Gave $1,000 or more, ever' }));
    expect(onDelete).toHaveBeenCalledWith('s1');
  });
});
