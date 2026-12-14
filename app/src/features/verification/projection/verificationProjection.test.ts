import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildVerificationSurfaceModel,
  type NonprofitVerificationFields,
  type VerificationStepState,
} from './verificationProjection';

const CANONICAL_ORDER = [
  'claimed',
  'email_verified',
  'phone_verified',
  'document_verified',
  'fully_verified',
];

const baseNonprofit = (
  overrides: Partial<NonprofitVerificationFields> = {},
): NonprofitVerificationFields => ({
  id: 'np-1',
  verification_status: 'unverified',
  allow_donations: null,
  charges_enabled: null,
  stripe_account_id: null,
  ein: '12-3456789',
  status: 'active',
  ...overrides,
});

const build = (
  overrides: Partial<NonprofitVerificationFields> = {},
  trustSnapshot: { trust_tier: number; computed_at: string } | null = null,
  mapPresence: { is_published: boolean } | null = null,
) =>
  buildVerificationSurfaceModel({
    nonprofit: baseNonprofit(overrides),
    trustSnapshot,
    mapPresence,
  });

describe('verification ladder', () => {
  const cases: Array<[string, VerificationStepState[]]> = [
    ['unverified', ['complete', 'current', 'todo', 'todo', 'todo']],
    ['email_verified', ['complete', 'complete', 'current', 'todo', 'todo']],
    ['phone_verified', ['complete', 'complete', 'complete', 'current', 'todo']],
    ['document_verified', ['complete', 'complete', 'complete', 'complete', 'current']],
    ['fully_verified', ['complete', 'complete', 'complete', 'complete', 'complete']],
  ];

  it.each(cases)('maps %s to the correct step states', (status, expected) => {
    const model = build({ verification_status: status });
    expect(model.status).toBe(status);
    expect(model.steps.map((s) => s.state)).toEqual(expected);
  });

  it.each([['in_review'], [null], ['garbage-value']])(
    'coerces unknown status %s to the unverified presentation without inventing steps',
    (status) => {
      const model = build({ verification_status: status as string | null });
      expect(model.status).toBe('unverified');
      expect(model.steps.map((s) => s.id)).toEqual(CANONICAL_ORDER);
      expect(model.steps.map((s) => s.state)).toEqual([
        'complete',
        'current',
        'todo',
        'todo',
        'todo',
      ]);
    },
  );

  it('keeps the canonical step order fixed regardless of inputs', () => {
    const inputs: Array<Parameters<typeof build>> = [
      [{ verification_status: 'fully_verified' }, { trust_tier: 4, computed_at: 'x' }, null],
      [{ verification_status: 'unverified', ein: null }, null, { is_published: true }],
      [{ verification_status: 'in_review', status: 'suspended' }, null, null],
    ];
    for (const [overrides, snapshot, presence] of inputs) {
      const model = build(overrides, snapshot ?? null, presence ?? null);
      expect(model.steps.map((s) => s.id)).toEqual(CANONICAL_ORDER);
    }
  });

  it('deep-links contact steps to the legacy wizard and document steps to settings security', () => {
    const model = build();
    const byId = Object.fromEntries(model.steps.map((s) => [s.id, s.actionHref]));
    expect(byId.claimed).toBeNull();
    expect(byId.email_verified).toBe('/workspace-verification/np-1?legacy=1');
    expect(byId.phone_verified).toBe('/workspace-verification/np-1?legacy=1');
    expect(byId.document_verified).toBe('settings:security');
    expect(byId.fully_verified).toBe('settings:security');
  });

  it('drops wizard links when the nonprofit id is unknown', () => {
    const model = build({ id: null });
    const email = model.steps.find((s) => s.id === 'email_verified');
    expect(email?.actionHref).toBeNull();
  });

  it('carries non-empty unlock copy on every step', () => {
    for (const step of build().steps) {
      expect(step.unlocks.trim().length).toBeGreaterThan(0);
    }
  });
});

describe('donations gate readout', () => {
  it('lists every unmet requirement for a fresh org', () => {
    const model = build();
    expect(model.donations.enabled).toBe(false);
    expect(model.donations.reasons).toEqual([
      'Verified 501(c)(3) status is required.',
      'Stripe charges are not enabled for this organization.',
      'Donations are switched off for this organization.',
    ]);
  });

  it('is enabled once verified (document or fully), charges enabled, and donations allowed', () => {
    const base = {
      stripe_account_id: 'acct_1',
      charges_enabled: true,
      allow_donations: true,
    };
    expect(build({ verification_status: 'fully_verified', ...base }).donations).toEqual({
      enabled: true,
      reasons: [],
    });
    expect(build({ verification_status: 'document_verified', ...base }).donations).toEqual({
      enabled: true,
      reasons: [],
    });
  });

  it.each([
    [
      'missing verification',
      { verification_status: 'unverified' },
      'Verified 501(c)(3) status is required.',
    ],
    [
      'stripe account without charges enabled',
      { stripe_account_id: 'acct_1', charges_enabled: false },
      'Stripe charges are not enabled for this organization.',
    ],
    [
      'donations switch off',
      { allow_donations: false },
      'Donations are switched off for this organization.',
    ],
  ])('reports %s', (_name, overrides, expectedReason) => {
    const model = build({
      verification_status: 'fully_verified',
      stripe_account_id: 'acct_1',
      charges_enabled: true,
      allow_donations: true,
      ...overrides,
    });
    expect(model.donations.enabled).toBe(false);
    expect(model.donations.reasons).toEqual([expectedReason]);
  });
});

describe('public visibility gate readout', () => {
  it('reads as off with no presence row', () => {
    const model = build();
    expect(model.publicVisibility.enabled).toBe(false);
    expect(model.publicVisibility.reasons).toEqual(['No published map presence.']);
  });

  it('reads as off when the presence row is unpublished', () => {
    const model = build({}, null, { is_published: false });
    expect(model.publicVisibility.reasons).toEqual(['Map presence exists but is not published.']);
  });

  it('adds the org status when it is not active', () => {
    const model = build({ status: 'suspended' }, null, { is_published: true });
    expect(model.publicVisibility.enabled).toBe(false);
    expect(model.publicVisibility.reasons).toEqual(['Organization status is suspended.']);
  });

  it('is enabled with a published row and an active org', () => {
    const model = build({}, null, { is_published: true });
    expect(model.publicVisibility).toEqual({ enabled: true, reasons: [] });
  });
});

describe('score', () => {
  it('is unearned without a computed trust-signals row', () => {
    expect(build().score).toEqual({ earned: false });
  });

  it('is earned only from the computed snapshot', () => {
    const model = build({}, { trust_tier: 3, computed_at: '2026-06-01T00:00:00Z' });
    expect(model.score).toEqual({
      earned: true,
      trustTier: 3,
      computedAt: '2026-06-01T00:00:00Z',
    });
  });
});

describe('score-integrity guard (string-level invariant)', () => {
  const source = readFileSync(
    join(process.cwd(), 'src/features/verification/projection/verificationProjection.ts'),
    'utf8',
  );

  it.each([
    ['planTier'],
    ['plan_type'],
    ['isVerified'],
    ['isPro'],
    ['payment'],
    ['subscription'],
    ['partner'],
    ['trust_score'],
    ['requiredTier'],
  ])('projection source never references %s', (token) => {
    expect(source).not.toContain(token);
  });
});
