import { describe, expect, it } from 'vitest';
import {
  buildAudiencePricingView,
  buildPricingPlans,
  pricingAudienceToRole,
  roleToPricingAudience,
} from './pricingPlansData';

describe('pricingPlansData', () => {
  it('returns flat nonprofit organization plans ($0, $50, $250, Enterprise)', () => {
    const monthly = buildPricingPlans(false);
    expect(monthly.map((p) => p.name)).toEqual(['Standard', 'Plus', 'Pro', 'Enterprise']);
    expect(monthly.map((p) => p.price)).toEqual(['$0', '$50', '$250', '']);
    expect(monthly[0].features).toContain('Grant discovery, deadlines & Suggest-mode drafting');
    expect(monthly[1].features).toContain('Approve mode + up to 5 custom cards & shared kits');
    expect(monthly[2].features).toContain('Auto mode + unlimited custom cards & kit authoring');
    expect(JSON.stringify(monthly)).not.toMatch(/\bcrm\b/i);

    const annual = buildPricingPlans(true);
    expect(annual[1].price).toBe('$42');
    expect(annual[1].note).toContain('$500/yr');
    expect(annual[2].price).toBe('$208');
    expect(annual[2].note).toContain('$2,500/yr');
  });

  it('returns 3 foundation tiers ($0 free, $300/mo or $250/mo annual, and Enterprise)', () => {
    const monthly = buildAudiencePricingView('foundation', false);
    expect(monthly.layout).toBe('three');
    expect(monthly.supportsBillingToggle).toBe(true);
    expect(monthly.plans.map((p) => [p.name, p.price])).toEqual([
      ['Standard', '$0'],
      ['Mind Light Foundation', '$300'],
      ['Enterprise', ''],
    ]);

    const annual = buildAudiencePricingView('foundation', true);
    expect(annual.plans[1].price).toBe('$250');
    expect(annual.plans[1].note).toContain('$3,000/yr');
  });

  it('returns 3 corporate CSR tiers ($0 free, $300/mo or $250/mo annual, and Enterprise)', () => {
    const monthly = buildAudiencePricingView('corporate', false);
    expect(monthly.layout).toBe('three');
    expect(monthly.plans.map((p) => [p.name, p.price])).toEqual([
      ['Standard', '$0'],
      ['Corporate Impact', '$300'],
      ['Enterprise', ''],
    ]);

    const annual = buildAudiencePricingView('corporate', true);
    expect(annual.plans[1].price).toBe('$250');
    expect(annual.plans[1].note).toContain('$3,000/yr');
  });

  it('returns single $0/forever Free Forever card for donors, volunteers, and beneficiaries', () => {
    const community = buildAudiencePricingView('community', false);
    expect(community.layout).toBe('single');
    expect(community.supportsBillingToggle).toBe(false);
    expect(community.plans).toHaveLength(1);
    expect(community.plans[0].name).toBe('Free Forever');
    expect(community.plans[0].price).toBe('$0');
    expect(community.plans[0].unit).toBe('/forever');
    expect(community.plans[0].roleHighlights?.map((r) => r.role)).toEqual([
      'Donors',
      'Volunteers',
      'Beneficiaries',
    ]);
  });

  it('maps hero roles to pricing audiences and surfaces board free-seat note', () => {
    expect(roleToPricingAudience('staff')).toBe('nonprofit');
    expect(roleToPricingAudience('board')).toBe('nonprofit');
    expect(roleToPricingAudience('foundations')).toBe('foundation');
    expect(roleToPricingAudience('corporate')).toBe('corporate');
    expect(roleToPricingAudience('donors_volunteers')).toBe('community');
    expect(roleToPricingAudience('beneficiaries')).toBe('community');

    const boardView = buildAudiencePricingView('nonprofit', false, 'board');
    expect(boardView.bannerNote).toMatch(/Board member seats/i);
    expect(pricingAudienceToRole('nonprofit', 'board')).toBe('board');
    expect(pricingAudienceToRole('community', 'beneficiaries')).toBe('beneficiaries');
  });
});
