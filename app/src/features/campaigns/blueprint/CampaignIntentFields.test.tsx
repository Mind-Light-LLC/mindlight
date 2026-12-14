import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CAMPAIGN_DRAFT_CONTRACT } from './campaignDraftContract';
import { CampaignIntentFields } from './CampaignIntentFields';

describe('CampaignIntentFields', () => {
  it('renders phases and fundraising link for initiative mode and adds a phase', () => {
    const patch = vi.fn();
    const draft = {
      ...CAMPAIGN_DRAFT_CONTRACT.empty(),
      campaignMode: 'initiative' as const,
      fundraisingLink: 'https://mindlight.studio/give/harvest-table/winter',
      phases: [{ id: 'phase-1', title: 'Phase 1', summary: 'Setup' }],
    };
    render(
      <CampaignIntentFields draft={draft} accent="#2563eb" orgUnderstanding={null} patch={patch} />,
    );
    expect(screen.getByLabelText('Giving URL')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /\+ Add phase/i }));
    expect(patch).toHaveBeenCalled();
  });
});
