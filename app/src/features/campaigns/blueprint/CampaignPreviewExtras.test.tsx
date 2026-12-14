import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GivingPagePreviewCard, PlannedPhasesCard } from './CampaignPreviewExtras';

describe('CampaignPreviewExtras', () => {
  it('renders giving page preview with copy link button and planned phases', () => {
    render(
      <>
        <GivingPagePreviewCard
          displayName="2026 Winter Drive"
          displayImpact="Feeds 200 families"
          displayGoal={25000}
          fundraisingLink="https://mindlight.studio/give/harvest-table/winter"
          accent="#2563eb"
        />
        <PlannedPhasesCard
          phases={[{ id: 'p1', title: 'Phase 1', summary: 'Prep' }]}
          accent="#2563eb"
        />
      </>,
    );
    expect(screen.getByTestId('campaign-preview-giving-page')).toBeInTheDocument();
    expect(screen.getByTestId('campaign-preview-phases')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('copy-giving-link-button'));
    expect(screen.getByText('Link copied')).toBeInTheDocument();
  });
});
