import { describe, expect, it } from 'vitest';
import { campaignsPageFixture } from '../data/campaignsPageData';
import {
  buildCaseForSupportDraft,
  buildGiftPyramidBriefDraft,
  buildLaunchReadinessBriefDraft,
  buildLeadershipAskEmailDraft,
  buildProgressUpdateEmailDraft,
  readVerifiedMoneyFigures,
} from './campaignWorkbenchDrafts';
import { buildGiftPyramidTiers, seedCampaignMilestones } from './campaignWorkbenchModel';

describe('campaignWorkbenchDrafts', () => {
  it('builds grounded Side Portal payloads across all 5 campaign cards with campaign-case artifactKind', () => {
    const data = campaignsPageFixture();
    const campaign = data.campaign!;
    const figures = readVerifiedMoneyFigures(data);
    expect(figures).toEqual({
      received: 36_000,
      giftsCount: 30,
      promised: 376_000,
      paidPledges: 76_000,
      pledgesCount: 3,
      goal: 1_200_000,
      status: 'active',
    });

    const progressEmail = buildProgressUpdateEmailDraft({ campaign, figures });
    expect(progressEmail.kind).toBe('stewardship_note');
    expect(progressEmail.artifactKind).toBe('campaign-case');
    expect(progressEmail.fallbackBody).toContain('$412,000 toward our $1,200,000 goal (34%)');
    expect(progressEmail.citations).toContain('Verified gifts received: $36,000 across 30 gifts');

    const tiers = buildGiftPyramidTiers(campaign.goal, [250_000, 100_000, 26_000]);
    const pyramidBrief = buildGiftPyramidBriefDraft({
      campaign,
      goal: campaign.goal,
      tiers,
      unattributedPledges: 1,
    });
    expect(pyramidBrief.kind).toBe('donor_brief');
    expect(pyramidBrief.artifactKind).toBe('campaign-case');
    expect(pyramidBrief.fallbackBody).toContain('Anchor Lead Gift (20%+)');
    expect(pyramidBrief.citations).toContain('Unattributed open pledges on record: 1');

    const caseDraft = buildCaseForSupportDraft({
      campaign,
      orgName: 'Harbor Stage',
      headline: 'Restoring the community stage for 400 youth artists',
      pillarNote: 'Safe rehearsal studios and accessible seating.',
      figures,
    });
    expect(caseDraft.kind).toBe('donor_brief');
    expect(caseDraft.artifactKind).toBe('campaign-case');
    expect(caseDraft.bodyLabel).toBe('Case for Support');
    expect(caseDraft.fallbackBody).toContain('Harbor Stage');
    expect(caseDraft.fallbackBody).toContain('Safe rehearsal studios and accessible seating.');

    const askEmail = buildLeadershipAskEmailDraft({
      campaign,
      prospect: {
        id: 'p-1',
        name: 'Marcus Sterling',
        email: 'marcus@example.org',
        askAmount: 240_000,
        stage: 'Ask Scheduled',
      },
      figures,
    });
    expect(askEmail.kind).toBe('stewardship_note');
    expect(askEmail.artifactKind).toBe('campaign-case');
    expect(askEmail.donorEmail).toBe('marcus@example.org');
    expect(askEmail.fallbackBody).toContain('Dear Marcus,');
    expect(askEmail.fallbackBody).toContain('$240,000');

    const milestones = seedCampaignMilestones(null);
    const readiness = buildLaunchReadinessBriefDraft({
      campaign,
      milestones,
      spanLine: 'Month 10 of 30.',
      figures,
    });
    expect(readiness.kind).toBe('donor_brief');
    expect(readiness.artifactKind).toBe('campaign-case');
    expect(readiness.fallbackBody).toContain('Month 10 of 30.');
    expect(readiness.fallbackBody).toContain('34% of goal committed');
  });
});
