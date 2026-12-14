import { describe, expect, it } from 'vitest';
import type { EvaluatedAssistanceRequest } from '@api/domains/disbursements';
import {
  CONFIDENTIAL_HOUSEHOLD_LABEL,
  canReleaseDisbursement,
  formatBlockingReason,
  formatResidentHouseholdLabel,
  formatShortUtcDate,
  resolveActorInitials,
  resolveActorName,
  sanitizeResidentSafeText,
} from './disbursementsGuards';

function makeEvaluated(
  overrides: Partial<EvaluatedAssistanceRequest['request']> = {},
  proofOverrides: Partial<EvaluatedAssistanceRequest['proofLock']> = {},
): EvaluatedAssistanceRequest {
  return {
    request: {
      id: 'req-1',
      nonprofitId: 'np-1',
      householdId: 'hh-1',
      householdName: 'Rivera Household',
      householdRestricted: false,
      enrollmentId: 'enr-1',
      programId: 'prog-1',
      receiptId: 'rec-1',
      fundId: 'fund-1',
      fundName: 'CalWORKs Housing Fund',
      fundExpiresAt: '2027-06-30T00:00:00Z',
      fundRestrictionType: 'restricted',
      fundBalanceDollars: 25000,
      payeeKind: 'landlord',
      payeeName: 'Oak Properties',
      payeeVendorId: 'ven-1',
      payeeVendorW9Status: 'verified',
      amountCents: 185000,
      currency: 'USD',
      purpose: 'Rent assistance',
      status: 'submitted',
      requestedBy: 'u-caseworker',
      approvedBy: null,
      approvedAt: null,
      paidAt: null,
      decisionReason: null,
      createdAt: '2026-11-20T12:00:00Z',
      updatedAt: '2026-11-20T12:00:00Z',
      ...overrides,
    },
    proofLock: {
      requestId: 'req-1',
      state: 'ready',
      blockingReasons: [],
      proofValidThrough: '2027-05-01T00:00:00Z',
      ...proofOverrides,
    },
  };
}

describe('disbursementsGuards', () => {
  it('masks confidential household names for unassigned staff and shows them for assigned staff', () => {
    expect(
      formatResidentHouseholdLabel(
        { householdId: 'hh-sec', householdName: 'Secret Family', householdRestricted: true },
        [],
      ),
    ).toBe(CONFIDENTIAL_HOUSEHOLD_LABEL);

    expect(
      formatResidentHouseholdLabel(
        { householdId: 'hh-sec', householdName: 'Secret Family', householdRestricted: true },
        ['hh-sec'],
      ),
    ).toBe('Secret Family');
  });

  it('strips resident income, routing/account numbers, and bank login tokens from free text', () => {
    const dirty =
      'Oak Properties account number: 987654321098 annual income $28,400 SSN 123-45-6789 bank login: tok_live';
    const cleaned = sanitizeResidentSafeText(dirty, 'Fallback');
    expect(cleaned).not.toContain('987654321098');
    expect(cleaned).not.toContain('$28,400');
    expect(cleaned).not.toContain('123-45-6789');
    expect(cleaned).not.toContain('tok_live');
    expect(cleaned).toContain('Oak Properties');
  });

  it('blocks release when Proof-Lock is blocked, actor is requester, or Finance role is absent', () => {
    const ready = makeEvaluated();
    expect(
      canReleaseDisbursement({
        evaluated: ready,
        actorUserId: 'u-finance',
        canApproveFinance: true,
      }),
    ).toEqual({ allowed: true, reason: null });

    expect(
      canReleaseDisbursement({
        evaluated: ready,
        actorUserId: 'u-caseworker',
        canApproveFinance: true,
      }).allowed,
    ).toBe(false);

    expect(
      canReleaseDisbursement({
        evaluated: ready,
        actorUserId: 'u-finance',
        canApproveFinance: false,
      }).allowed,
    ).toBe(false);

    const blocked = makeEvaluated(
      {},
      { state: 'blocked', blockingReasons: ['missing_payee_w9'], proofValidThrough: null },
    );
    const res = canReleaseDisbursement({
      evaluated: blocked,
      actorUserId: 'u-finance',
      canApproveFinance: true,
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('Missing payee W-9');
  });

  it('formats blocking reasons, UTC dates, and actor initials cleanly', () => {
    expect(formatBlockingReason('expired_or_missing_proof')).toBe('Expired or missing proof');
    expect(formatBlockingReason('incomplete_case_checklist')).toBe('Incomplete case checklist');
    expect(formatBlockingReason('missing_payee_w9')).toBe('Missing payee W-9');
    expect(formatBlockingReason('same_person_approver_blocked')).toBe('Requester cannot approve');
    expect(formatShortUtcDate('2027-05-15T00:00:00Z')).toBe('May 15, 2027');
    expect(formatShortUtcDate('invalid')).toBeNull();
    expect(resolveActorInitials('u-1', { 'u-1': 'Maya Patel' })).toBe('MP');
    expect(resolveActorInitials(null, {})).toBe('NA');
    expect(resolveActorInitials('a3b9c120-4e56-4812-9f12-1234567890ab', {})).toBe('ST');
    expect(resolveActorInitials('9f12', { '9f12': '   ' })).toBe('ST');
    expect(resolveActorName('u-1', { 'u-1': 'Maya Patel' })).toBe('Maya Patel');
    expect(resolveActorName('a3b9c120-4e56-4812-9f12-1234567890ab', {})).toBe('Finance staff');
    expect(resolveActorName(null, {}, 'Caseworker')).toBe('Caseworker');
  });
});
