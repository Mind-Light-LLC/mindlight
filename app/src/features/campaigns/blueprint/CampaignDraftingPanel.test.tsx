import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  CampaignComposerHeaderBar,
  CampaignDraftingPanel,
  CampaignIntentSummaryCard,
} from './CampaignDraftingPanel';
import type { CampaignOrgUnderstanding } from './campaignOrgContext';

const ORG: CampaignOrgUnderstanding = {
  orgId: 'org-1',
  orgName: 'Harvest Table',
  orgSlug: 'harvest-table',
  causeLabel: 'Food access',
  teamSizeLabel: '2-person',
  typicalAskRange: '$10k - $35k',
  defaultGoal: 20000,
  defaultMode: 'initiative',
  recentConversations: [{ when: 'Yesterday', summary: 'Discussed cold storage.' }],
  seasonalPattern: 'December drive raised $18k.',
  recommendedTypes: ['program', 'multi-year'],
  facets: [],
  pastCampaigns: [],
};

describe('CampaignDraftingPanel', () => {
  it('renders 4-step drafting state, summary card, and composer header bar', () => {
    const onBack = vi.fn();
    const onDraft = vi.fn();
    render(
      <>
        <CampaignDraftingPanel org={ORG} accent="#2563eb" draftStep={2} />
        <CampaignIntentSummaryCard org={ORG} mode="initiative" accent="#2563eb" />
        <CampaignComposerHeaderBar
          accent="#2563eb"
          provenance="Drafted by Phil"
          onBackToIntent={onBack}
          onDraftWithPhil={onDraft}
        />
      </>,
    );
    expect(screen.getByTestId('campaign-drafting-state')).toBeInTheDocument();
    expect(screen.getByTestId('campaign-intent-summary')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Change setup type/i }));
    expect(onBack).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /Re-draft with Phil/i }));
    expect(onDraft).toHaveBeenCalledTimes(1);
  });
});
