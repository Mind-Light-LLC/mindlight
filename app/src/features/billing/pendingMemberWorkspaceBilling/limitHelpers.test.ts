/**
 * These helpers decide what a workspace is allowed to do and what its billing
 * page claims it is allowed to do. A regression here is either a paywall
 * bypass (free workspace resolves to a paid tier) or a false promise (billing
 * page advertises a cap the server will not honour), so the entitlement
 * decisions are pinned even though the surrounding copy is free to change.
 */
import { describe, expect, it } from 'vitest';
import {
  getEffectivePlanType,
  getPlanRows,
  isUnlimitedTier,
  limitsTierBucket,
  pdfMonthlyCap,
  storageCapBytes,
} from './limitHelpers';

const HOUR = 60 * 60 * 1000;
const future = (ms = 24 * HOUR) => new Date(Date.now() + ms).toISOString();
const past = (ms = 24 * HOUR) => new Date(Date.now() - ms).toISOString();

describe('getEffectivePlanType', () => {
  it('defaults to free for null, undefined, empty, and whitespace', () => {
    for (const empty of [null, undefined, '', '   ']) {
      expect(getEffectivePlanType(empty, null)).toBe('free');
    }
  });

  it('promotes a FREE workspace to pro while its trial is still running', () => {
    expect(getEffectivePlanType('free', future())).toBe('pro');
  });

  it('drops back to free the moment the trial has expired', () => {
    expect(getEffectivePlanType('free', past())).toBe('free');
  });

  it('drops back to free on the exact expiry boundary — an expired trial is not a grace period', () => {
    expect(getEffectivePlanType('free', new Date(Date.now() - 1000).toISOString())).toBe('free');
  });

  it('never lets a trial DOWNGRADE a paying workspace', () => {
    // The trial branch is deliberately scoped to `raw === 'free'`. If that
    // narrowing is ever lost, a verified workspace with a stale trial date
    // would silently resolve to 'pro' and lose entitlements it pays for.
    expect(getEffectivePlanType('verified', future())).toBe('verified');
    expect(getEffectivePlanType('pro', future())).toBe('pro');
    expect(getEffectivePlanType('enterprise', future())).toBe('enterprise');
  });

  it('ignores an unparseable trial date rather than promoting on garbage', () => {
    expect(getEffectivePlanType('free', 'not-a-date')).toBe('free');
  });

  it('passes an unknown plan string through untouched — bucketing is a separate decision', () => {
    expect(getEffectivePlanType('mystery', null)).toBe('mystery');
  });
});

describe('limitsTierBucket', () => {
  it('collapses every verified-class label into one bucket', () => {
    for (const plan of ['verified', 'verified_partner', 'enterprise', 'os']) {
      expect(limitsTierBucket(plan)).toBe('verified');
    }
  });

  it('treats discovery as free', () => {
    expect(limitsTierBucket('discovery')).toBe('free');
  });

  it('is case-insensitive, so a capitalized plan string cannot fall out of its bucket', () => {
    expect(limitsTierBucket('VERIFIED')).toBe('verified');
    expect(limitsTierBucket('Enterprise')).toBe('verified');
    expect(limitsTierBucket('Discovery')).toBe('free');
  });

  it('defaults to free for null, undefined, and empty', () => {
    for (const empty of [null, undefined, '']) {
      expect(limitsTierBucket(empty)).toBe('free');
    }
  });
});

describe('isUnlimitedTier — the switch between capped and uncapped', () => {
  it('is true for exactly the verified-class tiers', () => {
    for (const plan of ['verified', 'verified_partner', 'enterprise', 'os']) {
      expect(isUnlimitedTier(plan)).toBe(true);
    }
  });

  it('is false for free, pro, discovery, and anything unrecognized', () => {
    for (const plan of ['free', 'pro', 'discovery', '', 'platinum']) {
      expect(isUnlimitedTier(plan)).toBe(false);
    }
  });

  it('is case-insensitive — "Verified" must not read as a capped tier', () => {
    expect(isUnlimitedTier('Verified')).toBe(true);
    expect(isUnlimitedTier('OS')).toBe(true);
  });
});

describe('pdfMonthlyCap', () => {
  it('gives verified-class tiers no cap', () => {
    expect(pdfMonthlyCap('verified')).toBe(Number.POSITIVE_INFINITY);
    expect(pdfMonthlyCap('enterprise')).toBe(Number.POSITIVE_INFINITY);
  });

  it('gives pro 50 and everything else 10', () => {
    expect(pdfMonthlyCap('pro')).toBe(50);
    expect(pdfMonthlyCap('free')).toBe(10);
    expect(pdfMonthlyCap('discovery')).toBe(10);
  });

  it('falls to the FLOOR for an unknown tier, never to unlimited', () => {
    expect(pdfMonthlyCap('platinum')).toBe(10);
    expect(pdfMonthlyCap('')).toBe(10);
  });

  it('is case-insensitive for pro', () => {
    expect(pdfMonthlyCap('PRO')).toBe(50);
  });
});

describe('storageCapBytes', () => {
  it('gives verified-class 50GB and everyone else 10GB', () => {
    expect(storageCapBytes('verified')).toBe(50 * 1024 ** 3);
    expect(storageCapBytes('os')).toBe(50 * 1024 ** 3);
    expect(storageCapBytes('pro')).toBe(10 * 1024 ** 3);
    expect(storageCapBytes('free')).toBe(10 * 1024 ** 3);
  });

  it('falls to the smaller cap for an unknown tier', () => {
    expect(storageCapBytes('platinum')).toBe(10 * 1024 ** 3);
  });
});

describe('getPlanRows — what the billing page promises the customer', () => {
  const idsOf = (plan: string) => getPlanRows(plan).map((r) => r.id);
  const rowFor = (plan: string, id: string) => getPlanRows(plan).find((r) => r.id === id)!;

  it('renders the same seven entitlement rows for every tier', () => {
    const expected = [
      'plan-events',
      'plan-campaigns',
      'plan-programs',
      'plan-team',
      'plan-phil',
      'plan-grants',
      'plan-financials',
    ];
    for (const plan of ['free', 'pro', 'verified']) {
      expect(idsOf(plan)).toEqual(expected);
    }
  });

  it('tells a free workspace it does NOT have the AI grant writer', () => {
    expect(rowFor('free', 'plan-grants').blurb).toMatch(/not included on this tier/i);
  });

  it('tells a free workspace it does NOT have financial intelligence', () => {
    expect(rowFor('free', 'plan-financials').blurb).toMatch(/not part of this tier/i);
  });

  it('tells a paid workspace it DOES have financial intelligence', () => {
    expect(rowFor('pro', 'plan-financials').blurb).toMatch(/included on this plan/i);
  });

  it('never advertises "no fixed cap" on a free row that actually has a cap, while keeping team seats uncapped', () => {
    // Team collaboration has no fixed seat cap on any tier (D-2026-11-12a);
    // every other capped row on free must still state its numeric limit.
    const rows = getPlanRows('free');
    const teamRow = rows.find((row) => row.id === 'plan-team');
    expect(teamRow?.blurb).toMatch(/no fixed cap on active team members/i);
    for (const row of rows.filter((r) => r.id !== 'plan-team')) {
      expect(row.blurb, `${row.id} on free`).not.toMatch(/no fixed (cap|daily request cap)/i);
    }
  });

  it('never leaks the literal string "unlimited" or "Infinity" into customer-facing copy', () => {
    for (const plan of ['free', 'pro', 'verified']) {
      for (const row of getPlanRows(plan)) {
        expect(row.blurb, `${plan}/${row.id}`).not.toMatch(/Infinity|\bunlimited\b/);
      }
    }
  });

  it('never renders "undefined" or "null" in a cap sentence', () => {
    for (const plan of ['free', 'pro', 'verified', 'platinum']) {
      for (const row of getPlanRows(plan)) {
        expect(row.blurb, `${plan}/${row.id}`).not.toMatch(/undefined|null|NaN/);
      }
    }
  });

  it('falls back to free-tier copy for an unknown plan rather than throwing', () => {
    expect(() => getPlanRows('platinum')).not.toThrow();
    expect(rowFor('platinum', 'plan-financials').blurb).toEqual(
      rowFor('free', 'plan-financials').blurb,
    );
  });

  it('gives every row the fields the UI renders', () => {
    for (const row of getPlanRows('pro')) {
      expect(row.id).toBeTruthy();
      expect(row.label).toBeTruthy();
      expect(row.blurb).toBeTruthy();
      expect(row.palette).toBeTruthy();
    }
  });
});
