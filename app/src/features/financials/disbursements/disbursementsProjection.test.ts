import { describe, expect, it } from 'vitest';
import type { DisbursementsOverview, EvaluatedAssistanceRequest } from '@api/domains/disbursements';
import {
  CONFIDENTIAL_HOUSEHOLD_LABEL,
  MAX_APPROVAL_TRAIL_ROWS,
  MAX_BANK_AND_BOOKS_ROWS,
  MAX_PROOF_BACKED_FUND_ROWS,
  MAX_REQUEST_ROWS,
  UNRESTRICTED_RUNWAY_NOTE,
} from './disbursementsGuards';
import {
  buildDisbursementsSurfaceModel,
  type DisbursementsSurfaceInput,
} from './disbursementsProjection';

function makeRequest(
  index: number,
  status: 'submitted' | 'approved' | 'paid' = 'submitted',
): EvaluatedAssistanceRequest {
  const ready = index % 2 === 0;
  return {
    request: {
      id: `req-${index}`,
      nonprofitId: 'np-1',
      householdId: `hh-${index}`,
      householdName: `Household ${index}`,
      householdRestricted: index === 1,
      enrollmentId: `enr-${index}`,
      programId: 'prog-1',
      receiptId: ready ? `rec-${index}` : null,
      fundId: `fund-${(index % 3) + 1}`,
      fundName: `Fund ${(index % 3) + 1}`,
      fundExpiresAt: '2027-06-30T00:00:00Z',
      fundRestrictionType: 'restricted',
      fundBalanceDollars: 15000,
      payeeKind: 'landlord',
      payeeName: `Payee ${index}`,
      payeeVendorId: `ven-${index}`,
      payeeVendorW9Status: ready ? 'verified' : 'missing',
      amountCents: 100_000 * index,
      currency: 'USD',
      purpose: 'Rent',
      status,
      requestedBy: index === 2 ? 'u-finance' : 'u-worker',
      approvedBy: status === 'submitted' ? null : 'u-approver',
      approvedAt: status === 'submitted' ? null : `2026-11-2${index}T12:00:00Z`,
      paidAt: null,
      decisionReason: null,
      createdAt: '2026-11-15T12:00:00Z',
      updatedAt: '2026-11-20T12:00:00Z',
    },
    proofLock: {
      requestId: `req-${index}`,
      state: ready ? 'ready' : 'blocked',
      blockingReasons: ready ? [] : ['missing_payee_w9'],
      proofValidThrough: ready ? '2027-08-01T00:00:00Z' : null,
    },
  };
}

describe('buildDisbursementsSurfaceModel', () => {
  it('enforces strict max row caps (4 requests, 2 funds, 2 bank/books, 3 approval trail) and confidential masking', () => {
    const staged = [1, 2, 3, 4, 5, 6].map((i) => makeRequest(i, 'submitted'));
    const approved = [1, 2, 3, 4, 5].map((i) => makeRequest(i + 10, 'approved'));
    const evaluatedRequests = [...staged, ...approved];
    const overview: DisbursementsOverview = {
      requests: evaluatedRequests.map((e) => e.request),
      evaluatedRequests,
      stagedAmountCents: 2_100_000,
      stagedCount: 6,
      blockedCount: 3,
      readyCount: 3,
      clawbackRisk: { paymentCount: 2, amountCents: 350_000, requestIds: ['req-1', 'req-3'] },
      waitingOnSecondApprover: {
        count: 5,
        amountCents: 1_900_000,
        readyCount: 2,
        blockedBySelfCount: 1,
        items: [],
      },
      drawdownPacket: {
        amountCents: 900_000,
        receiptBackedPaymentCount: 4,
        excludedUnbackedCount: 1,
        nextDueAt: '2027-06-30T00:00:00Z',
        receiptHashes: ['a'.repeat(64)],
        funds: [
          {
            fundId: 'fund-1',
            fundName: 'Fund 1',
            totalAmountCents: 400_000,
            proofBackedAmountCents: 400_000,
            proofBackedPercent: 100,
          },
          {
            fundId: 'fund-2',
            fundName: 'Fund 2',
            totalAmountCents: 300_000,
            proofBackedAmountCents: 240_000,
            proofBackedPercent: 80,
          },
          {
            fundId: 'fund-3',
            fundName: 'Fund 3',
            totalAmountCents: 200_000,
            proofBackedAmountCents: 100_000,
            proofBackedPercent: 50,
          },
        ],
      },
      payees: { landlordAndUtilityCount: 6, missingW9Count: 3 },
      households: [
        {
          id: 'hh-1',
          nonprofitId: 'np-1',
          displayName: 'Household 1',
          headPersonId: 'p-1',
          declaredSize: 3,
          city: 'Oakland',
          state: 'CA',
          postalCode: '94601',
          restricted: true,
          createdAt: '2026-11-01T00:00:00Z',
          updatedAt: '2026-11-01T00:00:00Z',
        },
      ],
    };

    const surfaceInput: DisbursementsSurfaceInput = {
      overview,
      funds: [
        {
          id: 'fund-1',
          name: 'Fund 1',
          type: 'temporarily',
          balanceDollars: 6000,
          createdAt: '2026-06-01T00:00:00Z',
          expiresAt: '2027-06-01T00:00:00Z',
        },
        { id: 'fund-2', name: 'Fund 2', type: 'temporarily', balanceDollars: 7000 },
        { id: 'fund-3', name: 'Fund 3', type: 'temporarily', balanceDollars: 8000 },
      ],
      plaidConnected: true,
      plaidLastSync: '2026-11-26T10:00:00Z',
      quickbooksConnected: false,
      unrestrictedCashDollars: 45000,
      monthlyBurnDollars: 10000,
      actorUserId: 'u-finance',
      canApproveFinance: true,
      assignedHouseholdIds: [],
      teamDisplayNamesById: { 'u-worker': 'Casey Worker', 'u-approver': 'Fin Approver' },
      now: new Date('2026-12-01T00:00:00Z'),
    };
    const model = buildDisbursementsSurfaceModel(surfaceInput);

    expect(model.requestRows).toHaveLength(MAX_REQUEST_ROWS);
    expect(model.allStagedRequestRows).toHaveLength(6);
    expect(model.proofBackedFunds).toHaveLength(MAX_PROOF_BACKED_FUND_ROWS);
    expect(model.bankAndBooksRows).toHaveLength(MAX_BANK_AND_BOOKS_ROWS);
    expect(model.approvalTrailRows).toHaveLength(MAX_APPROVAL_TRAIL_ROWS);
    expect(model.requestRows[0]?.residentLabel).toBe(CONFIDENTIAL_HOUSEHOLD_LABEL);
    expect(model.requestRows[0]?.payeeForResident).not.toContain('Household 1');
    // req-2 was requested by u-finance (same actor), so second-approver rule blocks release
    expect(model.requestRows[1]?.selfApprovalBlocked).toBe(true);
    expect(model.requestRows[1]?.canRelease).toBe(false);
    // req-4 is ready and requested by u-worker != u-finance, so release is allowed
    expect(model.requestRows[3]?.canRelease).toBe(true);
    expect(model.runwayMonths).toBe(4.5);
    expect(model.runwayNote).toBe(UNRESTRICTED_RUNWAY_NOTE);
    expect(model.freshnessLabel).toBe('Bank synced Nov 26, 2026');
    expect(model.staleUpdatedLabel).toBe('4 days ago');
    expect(model.hasAnyRequests).toBe(true);
    expect(model.totalRestrictedSpentDollars).toBe(9000);
    expect(model.totalRestrictedAwardDollars).toBe(30000);
    expect(model.approvalTrailRows[0]?.approvedAtIso).toMatch(/^2026-11-2/);
    expect(model.approvalTrailRows[0]?.requesterName).toBe('Casey Worker');
    expect(model.approvalTrailRows[0]?.approverName).toBe('Fin Approver');
  });

  it('uses safe role names and initials when actor UUIDs are absent from teamDisplayNamesById', () => {
    const reqWithUuid = makeRequest(1, 'approved');
    const overview: DisbursementsOverview = {
      requests: [
        {
          ...reqWithUuid.request,
          requestedBy: 'a3b9c120-4e56-4812-9f12-1234567890ab',
          approvedBy: 'f8d7e6c5-1234-4321-8888-abcdefabcdef',
        },
      ],
      evaluatedRequests: [
        {
          ...reqWithUuid,
          request: {
            ...reqWithUuid.request,
            status: 'submitted',
            requestedBy: 'a3b9c120-4e56-4812-9f12-1234567890ab',
          },
        },
      ],
      stagedAmountCents: 100_000,
      stagedCount: 1,
      blockedCount: 1,
      readyCount: 0,
      clawbackRisk: { paymentCount: 0, amountCents: 0, requestIds: [] },
      waitingOnSecondApprover: {
        count: 1,
        amountCents: 100_000,
        readyCount: 0,
        blockedBySelfCount: 0,
        items: [],
      },
      drawdownPacket: {
        amountCents: 0,
        receiptBackedPaymentCount: 0,
        excludedUnbackedCount: 0,
        nextDueAt: null,
        receiptHashes: [],
        funds: [],
      },
      payees: { landlordAndUtilityCount: 1, missingW9Count: 1 },
      households: [],
    };
    const model = buildDisbursementsSurfaceModel({
      overview,
      plaidConnected: true,
      plaidLastSync: '2026-12-01T00:00:00Z',
      now: new Date('2026-12-01T12:00:00Z'),
    });
    expect(model.staleUpdatedLabel).toBeNull();
    expect(model.approvalTrailRows[0]?.initialsChain).toBe('ST -> ST');
    expect(model.approvalTrailRows[0]?.requesterName).toBe('Caseworker');
    expect(model.approvalTrailRows[0]?.approverName).toBe('Finance approver');
    expect(model.allStagedRequestRows[0]?.requesterInitials).toBe('ST');
    expect(model.allStagedRequestRows[0]?.requesterName).toBe('Caseworker');
  });
});
