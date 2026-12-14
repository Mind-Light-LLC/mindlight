import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CampaignIntentGate } from './CampaignIntentGate';
import type { CampaignOrgUnderstanding } from './campaignOrgContext';

const ORG: CampaignOrgUnderstanding = {
  orgId: 'org-1',
  orgName: 'Harvest Table',
  orgSlug: 'harvest-table',
  causeLabel: 'Food access',
  teamSizeLabel: '2-person',
  typicalAskRange: '$10k - $35k',
  defaultGoal: 20000,
  defaultMode: 'fundraising',
  recentConversations: [],
  seasonalPattern: 'December window',
  recommendedTypes: ['program'],
  facets: [{ id: 'f1', facet: 'identity', label: 'Identity', summary: 'Food bank', source: 'org' }],
  pastCampaigns: [],
};

describe('CampaignIntentGate', () => {
  it('renders opening question and triggers mode change and blank start', () => {
    const onModeChange = vi.fn();
    const onContinueBlank = vi.fn();
    render(
      <CampaignIntentGate
        org={ORG}
        accent="#2563eb"
        mode="fundraising"
        selectedProgramId={null}
        programOptions={[{ id: 'p1', name: 'Mobile Pantry' }]}
        onModeChange={onModeChange}
        onProgramChange={vi.fn()}
        onContinueBlank={onContinueBlank}
        onSeedPast={vi.fn()}
      />,
    );
    expect(
      screen.getByText(/Are you setting a goal or creating a fundraising link/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('intent-choice-goal'));
    expect(onModeChange).toHaveBeenCalledWith('goal');
    fireEvent.click(screen.getByTestId('start-blank-button'));
    expect(onContinueBlank).toHaveBeenCalledWith('fundraising');
  });
});
