import { describe, expect, it } from 'vitest';
import { CAMPAIGN_PREVIEW_ORG_FIXTURES } from './campaignBlueprintPreviewFixtures';

describe('campaignBlueprintPreviewFixtures', () => {
  it('provides contrasting foodbank and youth nonprofit fixtures', () => {
    expect(CAMPAIGN_PREVIEW_ORG_FIXTURES.foodbank.understanding.orgName).toContain('Food Bank');
    expect(CAMPAIGN_PREVIEW_ORG_FIXTURES.youth.understanding.orgName).toContain('Youth');
    expect(
      CAMPAIGN_PREVIEW_ORG_FIXTURES.foodbank.understanding.pastCampaigns.length,
    ).toBeGreaterThan(0);
    expect(CAMPAIGN_PREVIEW_ORG_FIXTURES.youth.understanding.pastCampaigns.length).toBeGreaterThan(
      0,
    );
  });
});
