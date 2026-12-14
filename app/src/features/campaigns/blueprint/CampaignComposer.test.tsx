import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { deriveFinancialScale } from '@features/creation-studio';
import { CAMPAIGN_DRAFT_CONTRACT } from './campaignDraftContract';
import { CampaignComposer } from './CampaignComposer';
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
  recommendedTypes: ['program', 'equipment'],
  facets: [],
  pastCampaigns: [],
};

describe('CampaignComposer', () => {
  it('renders identity fields with donor/internal badges and curated campaign types', () => {
    const patch = vi.fn();
    render(
      <CampaignComposer
        draft={CAMPAIGN_DRAFT_CONTRACT.empty()}
        accent="#2563eb"
        scale={deriveFinancialScale({ donationTotal: 10000, maxProgramBudget: 25000 })}
        teamMembers={[]}
        programOptions={[{ id: 'p1', name: 'Mobile Pantry' }]}
        orgUnderstanding={ORG}
        onBackToIntent={vi.fn()}
        onDraftWithPhil={vi.fn()}
        patch={patch}
        fieldError={() => undefined}
      />,
    );

    expect(screen.getByText('Donor-facing')).toBeInTheDocument();
    expect(screen.getByText('Internal note')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Campaign name'), {
      target: { value: '2026 Winter Drive' },
    });
    expect(patch).toHaveBeenCalledWith({ name: '2026 Winter Drive' });

    fireEvent.click(screen.getByRole('button', { name: /\+ More types/i }));
    expect(screen.getByRole('button', { name: /Show curated types only/i })).toBeInTheDocument();
  });
});
