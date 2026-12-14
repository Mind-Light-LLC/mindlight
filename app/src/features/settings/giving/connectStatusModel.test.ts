import { describe, expect, it } from 'vitest';
import {
  deriveGivingReadiness,
  describeDisabledReason,
  describeRequirement,
  type GivingReadinessInput,
} from './connectStatusModel';

const base: GivingReadinessInput = {
  stripeAccountId: 'acct_1',
  chargesEnabled: false,
  verificationStatus: 'document_verified',
  allowDonations: false,
  live: null,
};

describe('deriveGivingReadiness', () => {
  it('no account is not connected', () => {
    expect(deriveGivingReadiness({ ...base, stripeAccountId: null }).kind).toBe('not_connected');
  });

  it('the live read wins over the stale row: onboarding finished shows ready', () => {
    const r = deriveGivingReadiness({
      ...base,
      live: { connected: true, chargesEnabled: true },
    });
    expect(r).toEqual({ kind: 'ready', donationsOn: false });
  });

  it('lists what Stripe still needs, past due first and flagged', () => {
    const r = deriveGivingReadiness({
      ...base,
      live: {
        connected: true,
        chargesEnabled: false,
        requirements: {
          currentlyDue: ['external_account', 'company.tax_id'],
          pastDue: ['tos_acceptance.date'],
          disabledReason: 'requirements.past_due',
          currentDeadline: '2026-11-01T00:00:00.000Z',
        },
      },
    });
    expect(r.kind).toBe('needs_info');
    if (r.kind !== 'needs_info') return;
    expect(r.due).toEqual([
      "Accept Stripe's terms of service",
      'A bank account for payouts',
      "The organization's EIN",
    ]);
    expect(r.pastDue).toEqual(["Accept Stripe's terms of service"]);
    expect(r.disabledReason).toMatch(/past due/);
    expect(r.deadline).toBe('2026-11-01T00:00:00.000Z');
  });

  it('nothing due but pending verification reads as under review', () => {
    const r = deriveGivingReadiness({
      ...base,
      live: {
        connected: true,
        chargesEnabled: false,
        requirements: { currentlyDue: [], pendingVerification: ['company.tax_id'] },
      },
    });
    expect(r.kind).toBe('under_review');
  });

  it('charges on but the org unverified never reads as ready', () => {
    for (const verificationStatus of [null, 'unverified', 'email_verified', 'phone_verified']) {
      const r = deriveGivingReadiness({
        ...base,
        verificationStatus,
        allowDonations: true,
        live: { connected: true, chargesEnabled: true },
      });
      expect(r).toEqual({ kind: 'needs_verification', switchOn: true });
    }
  });

  it('before the live read answers, the stored charges flag decides', () => {
    expect(deriveGivingReadiness({ ...base, chargesEnabled: true }).kind).toBe('ready');
    expect(deriveGivingReadiness(base).kind).toBe('needs_info');
  });

  it('a live read saying not connected wins over a stored id', () => {
    expect(deriveGivingReadiness({ ...base, live: { connected: false } }).kind).toBe(
      'not_connected',
    );
  });
});

describe('requirement copy', () => {
  it('maps verification documents by who they are for', () => {
    expect(describeRequirement('company.verification.document')).toMatch(/organization/);
    expect(describeRequirement('representative.verification.document')).toMatch(/photo ID/);
    expect(describeRequirement('person_123.dob.day')).toMatch(/representative/);
  });

  it('falls back to a readable form of an unknown code', () => {
    expect(describeRequirement('something_new.field')).toBe('something new field');
  });

  it('describes disabled reasons without Stripe jargon', () => {
    expect(describeDisabledReason(null)).toBeNull();
    expect(describeDisabledReason('rejected.fraud')).toMatch(/declined/);
    expect(describeDisabledReason('under_review')).toMatch(/reviewing/);
  });
});
