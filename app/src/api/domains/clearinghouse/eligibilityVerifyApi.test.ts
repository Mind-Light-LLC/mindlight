import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildPhoneApprovalUrl,
  classifyIncomeFplBandUsd,
  completePhoneVerification,
  createPhoneVerificationSession,
  loadBeneficiaryVerificationWallet,
  resolveVerificationSessionByToken,
  revokeBeneficiaryConsentGrant,
} from './eligibilityVerifyApi';

vi.mock('@api/client', () => ({
  default: {
    invoke: vi.fn(async () => ({ data: null, error: new Error('sandbox fallback') })),
  },
}));

describe('eligibilityVerifyApi', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('classifies 2026 Federal Poverty Level income bands deterministically', () => {
    expect(classifyIncomeFplBandUsd(15_000, 1)).toBe('<= 100% FPL');
    expect(classifyIncomeFplBandUsd(36_000, 3)).toBe('<= 138% FPL');
    expect(classifyIncomeFplBandUsd(50_000, 3)).toBe('<= 200% FPL');
    expect(classifyIncomeFplBandUsd(75_000, 3)).toBe('<= 300% FPL');
    expect(classifyIncomeFplBandUsd(120_000, 3)).toBe('> 300% FPL');
  });

  it('builds a clean Mind Light phone approval URL', () => {
    expect(buildPhoneApprovalUrl('mlv_abc123', 'https://mindlight.studio')).toBe(
      'https://mindlight.studio/verify/eligibility/mlv_abc123',
    );
  });

  it('creates a session, resolves by token, mints zero-PII claims, and supports instant revocation', async () => {
    const session = await createPhoneVerificationSession({
      scopeId: 'ben-test-1',
      programLabel: 'Market Choice Pantry',
      organizationName: 'Bright Harbor Community',
      triggerMode: 'beneficiary_phil',
      phoneNumber: '+1 (415) 555-4821',
    });

    expect(session.approvalToken).toMatch(/^mlv_/);
    expect(session.phoneLast4).toBe('4821');
    expect(session.status).toBe('pending_phone');

    const resolved = resolveVerificationSessionByToken(session.approvalToken);
    expect(resolved?.session.programLabel).toBe('Market Choice Pantry');

    const completed = completePhoneVerification({
      token: session.approvalToken,
      sourceProvider: 'argyle_payroll',
      annualIncomeUsd: 34_000,
      householdSize: 3,
      stateCode: 'ca',
      zipCode: '94538',
      shareImmediately: true,
    });

    expect(completed).not.toBeNull();
    expect(completed?.session.status).toBe('verified');
    expect(completed?.claims.map((c) => `${c.claimType}:${c.claimValue}`)).toEqual([
      'income_fpl_band:<= 138% FPL',
      'residency_state_zip:CA 94538',
      'household_size:3 person household',
    ]);
    expect(completed?.claims.every((c) => c.zeroPiiAttestation)).toBe(true);
    expect(completed?.grant?.status).toBe('active');

    const walletAfterRevoke = revokeBeneficiaryConsentGrant(
      'ben-test-1',
      completed?.grant?.id ?? '',
    );
    expect(walletAfterRevoke.grants[0]?.status).toBe('revoked');

    const persisted = loadBeneficiaryVerificationWallet('ben-test-1');
    expect(persisted.claims).toHaveLength(3);
  });
});
