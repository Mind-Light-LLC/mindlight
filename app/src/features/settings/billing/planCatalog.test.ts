import { describe, expect, it } from 'vitest';
import {
  PLAN_LABEL,
  PLAN_LIMITS,
  PLAN_TAGS,
  detailFeatures,
  formatPlanPrice,
  normalizePlanTier,
} from './planCatalog';

describe('planCatalog', () => {
  it('mirrors enforced D-2026-12-14b entitlements for Plus, Pro, and Enterprise', () => {
    expect(PLAN_TAGS.pro).toEqual([
      'Unlimited team members',
      'Kit authoring',
      '990 & Donor Intelligence',
    ]);
    expect(PLAN_LIMITS.pro.find((row) => row.label === 'Team members')?.value).toBe(
      'Unlimited (no per-seat fees)',
    );
    expect(PLAN_LIMITS.plus.find((row) => row.label === 'Task autonomy')?.value).toBe(
      'Suggest + Approve',
    );
    expect(PLAN_LIMITS.plus.find((row) => row.label === 'Custom widgets & kits')?.value).toBe(
      'Up to 5 custom + shared widgets & kits',
    );
    expect(PLAN_LIMITS.plus.find((row) => row.label === 'AI grant writes')?.value).toBe(
      'Included (uses shared Phil capacity)',
    );
    expect(PLAN_LIMITS.pro.find((row) => row.label === 'Custom widgets & kits')?.value).toBe(
      'Unlimited custom widgets & kit authoring',
    );
    expect(PLAN_LIMITS.pro.find((row) => row.label === 'Pro workflows')?.value).toContain(
      '990 prep',
    );
  });

  it('normalizes verified aliases to Enterprise while keeping legacy pro_max distinct', () => {
    expect(PLAN_LABEL.verified).toBe('Enterprise');
    expect(PLAN_LABEL.verified_partner).toBe('Enterprise');
    expect(PLAN_LABEL.pro_max).toBe('Pro Max');
    expect(normalizePlanTier('verified')).toBe('enterprise');
    expect(normalizePlanTier('verified_partner')).toBe('enterprise');
    expect(normalizePlanTier('pro_max')).toBe('pro_max');
    expect(normalizePlanTier(null)).toBe('free');
    expect(
      formatPlanPrice({ id: 'pro', name: 'Mind Light Pro', price: 250, priceAnnual: 2500 }, 'year'),
    ).toEqual({ amount: '$2,500', per: '/yr (2 months free)' });
    expect(
      formatPlanPrice(
        { id: 'enterprise', name: 'Enterprise', price: 'Reach out for pricing' },
        'month',
      ),
    ).toEqual({ amount: 'Reach out for pricing', per: '' });
    expect(detailFeatures(['Unlimited team members', 'Grant search'])).toEqual(['Grant search']);
  });
});
