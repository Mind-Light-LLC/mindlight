import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';
import ResultsPanel from './ResultsPanel';

describe('ResultsPanel', () => {
  it('renders segment stats, fiscal year label, and outreach bar when donors match', async () => {
    const { rerender } = render(
      <ResultsPanel
        filteredDonors={[
          {
            id: 'd-1',
            name: 'Ada Lovelace',
            email: 'ada@example.org',
            totalGiven: 1200,
            giftCount: 2,
          },
        ]}
        segmentStats={{ count: 1, pctOfTotal: 50, totalGiving: 1200, avgScore: 84 }}
        fiscalYearLabel="FY2026"
      />,
    );
    expect(screen.getByText(/Fiscal year in progress: FY2026/)).toBeInTheDocument();
    expect(await screen.findByTestId('segment-draft-outreach-btn')).toBeInTheDocument();

    rerender(
      <ResultsPanel
        filteredDonors={[]}
        segmentStats={{ count: 0, pctOfTotal: 0, totalGiving: 0, avgScore: 0 }}
      />,
    );
    expect(await screen.findByText('No donors match this segment criteria')).toBeInTheDocument();
  });
});
