import { describe, expect, it } from 'vitest';
import {
  buildFundraisingLink,
  draftCampaignFromUnderstanding,
  seedDraftFromPastCampaign,
  type CampaignOrgUnderstanding,
} from './campaignOrgContext';

const SAMPLE_ORG: CampaignOrgUnderstanding = {
  orgId: 'harvest-table-food-bank',
  orgName: 'Harvest Table Food Bank',
  orgSlug: 'harvest-table',
  causeLabel: 'Community food access',
  teamSizeLabel: '2-person team',
  typicalAskRange: '$10k - $35k',
  defaultGoal: 22000,
  defaultMode: 'initiative',
  recentConversations: [
    { when: '2 days ago', summary: 'Discussed cold storage expansion across 3 church sites.' },
  ],
  seasonalPattern: 'December: 2025 Winter Food Drive raised $18,400.',
  recommendedTypes: ['program', 'multi-year', 'equipment', 'emergency'],
  facets: [],
  pastCampaigns: [
    {
      id: 'past-1',
      name: '2025 Winter Food Drive',
      campaignType: 'program',
      campaignMode: 'fundraising',
      raised: 18400,
      goal: 18000,
      programId: 'prog-1',
      programName: 'Weekend Family Boxes',
      impactStatement: 'Feeds local families.',
      description: 'Annual drive.',
      startDate: '2025-11-01',
      endDate: '2025-12-31',
      fundraisingLink: 'https://mindlight.studio/give/harvest-table/2025-winter-food-drive',
      phases: [],
    },
  ],
};

describe('campaignOrgContext', () => {
  it('builds a clean mindlight.studio giving link', () => {
    expect(buildFundraisingLink('Harvest Table!', '2026 Winter Drive')).toBe(
      'https://mindlight.studio/give/harvest-table/2026-winter-drive',
    );
  });

  it('seeds from a past campaign with dates bumped one year and provenance', () => {
    const seeded = seedDraftFromPastCampaign(SAMPLE_ORG.pastCampaigns[0], SAMPLE_ORG);
    expect(seeded.name).toBe('2026 Winter Food Drive');
    expect(seeded.startDate).toBe('2026-11-01');
    expect(seeded.endDate).toBe('2026-12-31');
    expect(seeded.fundraisingLink).toBe(
      'https://mindlight.studio/give/harvest-table/2026-winter-food-drive',
    );
    expect(seeded.draftProvenance).toContain('2025 Winter Food Drive');
  });

  it('omits fundraising link for goal mode and includes phases for initiative mode', () => {
    const goalDraft = draftCampaignFromUnderstanding(SAMPLE_ORG, {
      mode: 'goal',
      campaignType: 'program',
      programId: 'prog-1',
      programName: 'Mobile Food Pantry',
    });
    expect(goalDraft.fundraisingLink).toBeNull();
    expect((goalDraft.phases ?? []).length).toBeGreaterThanOrEqual(2);

    const initiativeDraft = draftCampaignFromUnderstanding(SAMPLE_ORG, {
      mode: 'initiative',
      campaignType: 'multi-year',
      programId: 'prog-1',
      programName: 'Mobile Food Pantry',
    });
    expect(initiativeDraft.fundraisingLink).toContain(
      'https://mindlight.studio/give/harvest-table/',
    );
    expect((initiativeDraft.phases ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it('never leaks unrelated scholarship copy into another nonprofit', () => {
    const foodBankOrg: CampaignOrgUnderstanding = {
      ...SAMPLE_ORG,
      orgId: 'atlas-us-300554038',
      orgName: 'San Lorenzo Family Help Center',
      orgSlug: 'san-lorenzo-family-help-center',
      facets: [
        {
          id: 'identity',
          facet: 'identity',
          label: 'Identity',
          summary:
            'We support families in Alameda County by distributing nutritious food to those who need it most.',
          source: 'nonprofits',
        },
      ],
    };
    const draft = draftCampaignFromUnderstanding(foodBankOrg, {
      mode: 'goal',
      campaignType: 'program',
      programId: null,
      programName: null,
    });
    expect(draft.name).toContain('San Lorenzo Family Help Center');
    expect(draft.name).not.toContain('Scholarship');
    expect(draft.impactStatement).toContain('distributing nutritious food');
    expect(draft.description).not.toContain('Bay Area Youth Fund');
  });
});
