import { describe, expect, it } from 'vitest';
import { buildCorporatePricingView, buildFoundationPricingView } from './pricingInstitutionalPlans';

describe('pricingInstitutionalPlans', () => {
  it('builds monthly and annual views for Foundations and Corporate', () => {
    const fMonthly = buildFoundationPricingView(false);
    const fAnnual = buildFoundationPricingView(true);
    expect(fMonthly.plans.length).toBeGreaterThanOrEqual(2);
    expect(fAnnual.plans.length).toBe(fMonthly.plans.length);

    const cMonthly = buildCorporatePricingView(false);
    const cAnnual = buildCorporatePricingView(true);
    expect(cMonthly.plans.length).toBeGreaterThanOrEqual(2);
    expect(cAnnual.plans.length).toBe(cMonthly.plans.length);
  });
});
