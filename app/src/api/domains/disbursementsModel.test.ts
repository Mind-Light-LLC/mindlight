import { describe, expect, it } from 'vitest';
import {
  computeClawbackRisk,
  computeDrawdownPacketSummary,
  computePayeeW9Summary,
  computeWaitingOnSecondApprover,
  toAssistanceRequest,
  type ClawbackRiskSummary,
  type DrawdownPacketSummary,
  type FundProofSummary,
  type PayeeW9Summary,
  type ProofLockEvaluation,
  type WaitingOnSecondApproverSummary,
} from './disbursementsModel';
import { toEligibilityReceipt } from './eligibilityVerificationRows';

const NOW = new Date('2026-11-26T12:00:00Z');
const HASH = 'c'.repeat(64);

const rawReceipt = {
  id: 'rec-1',
  nonprofit_id: 'np-1',
  household_id: 'hh-1',
  applicant_person_id: 'p-1',
  enrollment_id: 'enr-1',
  program_id: 'prog-1',
  consent_id: 'con-1',
  income_band: 'Under 50% AMI',
  income_basis: 'ami',
  income_percent: 40,
  household_size: 3,
  assurance_tier: 1,
  source: 'bank',
  receipt_hash: HASH,
  status: 'approved',
  approved_by: 'u-elig-approver',
  approved_at: '2026-11-10T00:00:00Z',
  expires_at: '2027-02-01T00:00:00Z',
  revoked_at: null,
  decision_reason: null,
  created_by: 'u-worker',
  created_at: '2026-11-10T00:00:00Z',
  updated_at: '2026-11-10T00:00:00Z',
};

const rawRequest = {
  id: 'req-1',
  nonprofit_id: 'np-1',
  household_id: 'hh-1',
  enrollment_id: 'enr-1',
  program_id: 'prog-1',
  receipt_id: 'rec-1',
  fund_id: 'fund-1',
  payee_kind: 'landlord',
  payee_name: 'Oak Street Properties',
  payee_vendor_id: 'ven-1',
  amount_cents: '185000',
  currency: 'USD',
  purpose: 'December rent assistance',
  status: 'submitted',
  requested_by: 'u-worker',
  approved_by: null,
  approved_at: null,
  paid_at: null,
  decision_reason: null,
  created_at: '2026-11-25T10:00:00Z',
  updated_at: '2026-11-25T10:00:00Z',
  households: { display_name: 'Delgado', restricted: false },
  vendors: { w9_status: 'verified' },
  nonprofit_funds: {
    name: 'County Rent Relief',
    expires_at: '2027-06-30T00:00:00Z',
    restriction_type: 'restricted',
    balance: 50000,
  },
};

describe('disbursementsModel portfolio summaries', () => {
  it('computes clawback risk, waiting-on-second-approver queue, drawdown packet, and W-9 summary', () => {
    const receipt = toEligibilityReceipt(rawReceipt);
    const submittedReq = toAssistanceRequest(rawRequest);
    const paidReq = toAssistanceRequest({
      ...rawRequest,
      id: 'req-2',
      status: 'paid',
      approved_by: 'u-finance',
      approved_at: '2026-11-25T14:00:00Z',
      paid_at: '2026-11-26T09:00:00Z',
      payee_kind: 'utility',
      payee_vendor_id: 'ven-2',
      vendors: { w9_status: null },
    });
    const receiptsById = new Map([[receipt.id, receipt]]);

    const clawback: ClawbackRiskSummary = computeClawbackRisk(
      [submittedReq, paidReq],
      receiptsById,
    );
    expect(clawback).toEqual({
      paymentCount: 2,
      amountCents: 370000,
      requestIds: ['req-1', 'req-2'],
    });

    const evalMap = new Map<string, ProofLockEvaluation>([
      [
        submittedReq.id,
        {
          requestId: submittedReq.id,
          state: 'ready',
          blockingReasons: [],
          proofValidThrough: receipt.expiresAt,
        },
      ],
    ]);
    const waitingSelf: WaitingOnSecondApproverSummary = computeWaitingOnSecondApprover({
      requests: [submittedReq],
      evaluationsById: evalMap,
      actorUserId: 'u-worker',
    });
    expect([waitingSelf.blockedBySelfCount, waitingSelf.count]).toEqual([1, 0]);

    const waitingFinance = computeWaitingOnSecondApprover({
      requests: [submittedReq],
      evaluationsById: evalMap,
      actorUserId: 'u-finance',
    });
    expect([waitingFinance.count, waitingFinance.readyCount, waitingFinance.amountCents]).toEqual([
      1, 1, 185000,
    ]);

    const drawdown: DrawdownPacketSummary = computeDrawdownPacketSummary(
      [submittedReq, paidReq],
      receiptsById,
      NOW,
    );
    const fundSummary: FundProofSummary = drawdown.funds[0];
    expect(drawdown).toMatchObject({
      amountCents: 185000,
      receiptBackedPaymentCount: 1,
      excludedUnbackedCount: 0,
      nextDueAt: '2027-06-30T00:00:00Z',
      receiptHashes: [HASH],
    });
    expect(fundSummary.proofBackedPercent).toBe(100);

    const payees: PayeeW9Summary = computePayeeW9Summary([submittedReq, paidReq]);
    expect(payees).toEqual({ landlordAndUtilityCount: 2, missingW9Count: 1 });
  });
});
