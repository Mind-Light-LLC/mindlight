import { describe, expect, it } from 'vitest';
import {
  computeAssuranceTierShares,
  computeEmergencyExceptions,
  computeExpiringProofs,
  computeVerificationQueueSummary,
  computeWalletPassCounts,
  type EligibilityPass,
  type EligibilityReceipt,
  type VerificationOverview,
} from '@api/domains/eligibilityVerification';
import {
  eligibilityPassesFigureModel,
  emergencyExceptionsRosterModel,
  expiringProofsFigureModel,
  sourcesRosterModel,
  whatWeKeepFigureModel,
} from './passesAndPrivacyFaces';

const NOW = new Date('2026-11-20T12:00:00Z');

function makeOverview(): VerificationOverview {
  const receipts: EligibilityReceipt[] = [
    {
      id: 'exc-1',
      nonprofitId: 'np-1',
      householdId: 'hh-1',
      householdName: 'Exception Household 1',
      householdRestricted: false,
      applicantPersonId: 'p-1',
      enrollmentId: null,
      programId: 'prog-1',
      programName: 'Crisis Shelter',
      consentId: null,
      incomeBand: '<=30% AMI',
      incomeBasis: 'ami',
      incomePercent: 25,
      householdSize: 2,
      assuranceTier: 3,
      source: 'self_attestation',
      receiptHash: '1'.repeat(64),
      status: 'approved',
      approvedBy: 'sup-1',
      approvedAt: '2026-11-16T00:00:00Z',
      expiresAt: '2026-11-30T00:00:00Z',
      revokedAt: null,
      decisionReason: null,
      createdBy: 'staff-1',
      createdAt: '2026-11-16T00:00:00Z',
      updatedAt: '2026-11-16T00:00:00Z',
    },
    {
      id: 'exc-overdue',
      nonprofitId: 'np-1',
      householdId: 'hh-2',
      householdName: 'Overdue Household',
      householdRestricted: false,
      applicantPersonId: 'p-2',
      enrollmentId: null,
      programId: 'prog-1',
      programName: 'Crisis Shelter',
      consentId: null,
      incomeBand: '<=30% AMI',
      incomeBasis: 'ami',
      incomePercent: 25,
      householdSize: 2,
      assuranceTier: 3,
      source: 'self_attestation',
      receiptHash: '2'.repeat(64),
      status: 'pending',
      approvedBy: null,
      approvedAt: null,
      expiresAt: null,
      revokedAt: null,
      decisionReason: null,
      createdBy: 'staff-1',
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-01T00:00:00Z',
    },
  ];
  const passes: EligibilityPass[] = [
    {
      id: 'pass-a',
      nonprofitId: 'np-1',
      householdId: 'hh-1',
      householdName: 'Exception Household 1',
      householdRestricted: false,
      receiptId: 'exc-1',
      serial: 'ser-a',
      platform: 'apple',
      status: 'issued',
      goodThrough: '2027-02-01',
      issuedBy: 'staff-1',
      issuedAt: '2026-11-16T00:00:00Z',
      revokedAt: null,
      revocationReason: null,
      createdAt: '2026-11-16T00:00:00Z',
      updatedAt: '2026-11-16T00:00:00Z',
    },
  ];
  return {
    receipts,
    passes,
    consents: [],
    incomeLimits: [],
    documentRequests: [],
    households: [],
    queue: computeVerificationQueueSummary(receipts, [], NOW),
    assuranceTiers: computeAssuranceTierShares(receipts, NOW),
    expiringProofs: computeExpiringProofs(receipts, [], NOW),
    emergencyExceptions: computeEmergencyExceptions(receipts, [], NOW),
    walletPasses: computeWalletPassCounts(passes, [], [], NOW),
  };
}

describe('passesAndPrivacyFaces', () => {
  it('builds eligibilityPassesFigureModel and expiringProofsFigureModel with summary support', () => {
    const overview = makeOverview();
    const passesFull = eligibilityPassesFigureModel(overview, { visibility: 'full' });
    expect(passesFull.value).toEqual({ display: '1', unit: 'active pass', zero: false });
    expect(passesFull.line).toContain('Apple Wallet 1');
    expect(passesFull.line).toContain('Confidential households never get a Wallet pass');
    expect(eligibilityPassesFigureModel(overview, { visibility: 'summary' }).line).toBe(
      'Totals only.',
    );

    const proofsFull = expiringProofsFigureModel(overview, { visibility: 'full' });
    expect(proofsFull.value).toEqual({ display: '1', unit: 'in 14 days', zero: false });
    expect(proofsFull.status).toEqual({ label: 'Renewals due', tone: 'warn' });
    expect(expiringProofsFigureModel(null, { visibility: 'full' }).status).toEqual({
      label: 'Clear',
      tone: 'ok',
    });
  });

  it('builds emergencyExceptionsRosterModel and hides household names in summary', () => {
    const overview = makeOverview();
    const full = emergencyExceptionsRosterModel(overview, { visibility: 'full' });
    expect(full.total).toBe(2);
    expect(full.members).toHaveLength(2);
    expect(full.byStatus).toEqual([
      { label: 'Overdue', tone: 'danger', count: 1 },
      { label: '14-day clock', tone: 'warn', count: 1 },
    ]);

    const summary = emergencyExceptionsRosterModel(overview, { visibility: 'summary' });
    expect(summary.members).toEqual([]);
    expect(summary.byStatus).toHaveLength(2);
    expect(summary.action).toBeUndefined();
  });

  it('keeps IRS Form 8821 and Utility account strictly Not connected in sourcesRosterModel', () => {
    const full = sourcesRosterModel({ visibility: 'full' }, [
      { id: 'bank_and_payroll', status: 'connected' },
      { id: 'irs_transcript_8821', status: 'connected' },
      { id: 'utility_account', status: 'connected' },
    ]);
    expect(full.total).toBe(3);
    expect(full.members.map((m) => [m.title, m.status.label])).toEqual([
      ['Bank and payroll deposits', 'Connected'],
      ['IRS transcript with Form 8821 consent', 'Not connected'],
      ['Utility account', 'Not connected'],
    ]);

    const summary = sourcesRosterModel({ visibility: 'summary' });
    expect(summary.members).toEqual([]);
    expect(summary.byStatus.some((s) => s.label === 'Not connected')).toBe(true);
  });

  it('builds whatWeKeepFigureModel with privacy contract summary', () => {
    const full = whatWeKeepFigureModel({ visibility: 'full' });
    expect(full.value).toEqual({ display: '6', unit: 'fields kept', zero: false });
    expect(full.status).toEqual({ label: '3 never kept', tone: 'ok' });
    expect(full.line).toContain('bank login or account numbers');

    const summary = whatWeKeepFigureModel({ visibility: 'summary' });
    expect(summary.line).toBe('Income band and percent only. Totals only.');
    expect(summary.action).toBeUndefined();
  });
});
