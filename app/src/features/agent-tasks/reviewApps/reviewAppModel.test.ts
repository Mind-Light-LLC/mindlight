import { describe, expect, it } from 'vitest';
import {
  isDomainApproveBlocked,
  parseWorkItemDomainReview,
  sanitizeIncomeBand,
} from './reviewAppModel';

describe('parseWorkItemDomainReview', () => {
  it('parses eligibility verification rows with initials only and strips raw income or account numbers', () => {
    const parsed = parseWorkItemDomainReview({
      capabilityKey: 'eligibility_verification_approve',
      draftAction: {
        actionName: 'eligibility_receipt_approve',
        payload: {
          firstName: 'Maria',
          lastName: 'Gonzalez',
          incomeBand: '<= 50% AMI ($48,250)',
          annualIncome: 48250,
          accountNumber: '9876543210',
          routingNumber: '021000021',
          householdSize: 4,
          verificationSource: 'payroll',
          goodThroughDate: '2027-05-22',
          receiptHash: 'sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
          confidential: true,
        },
      },
    });

    expect(parsed).toEqual({
      kind: 'verification',
      residentLabel: 'Maria G.',
      incomeBand: '<= 50% AMI ()',
      householdSize: 4,
      verificationSource: 'payroll',
      goodThroughDate: 'May 22, 2027',
      receiptHashPrefix: '9f86d08188',
      confidentialCase: true,
    });
    expect(JSON.stringify(parsed)).not.toContain('Gonzalez');
    expect(JSON.stringify(parsed)).not.toContain('48250');
    expect(JSON.stringify(parsed)).not.toContain('9876543210');
    expect(JSON.stringify(parsed)).not.toContain('021000021');
    expect(sanitizeIncomeBand('$52,400 account 123456789')).toBe('account');
  });

  it('does not confuse grant NOFO eligibility keys with resident eligibility verification', () => {
    expect(
      parseWorkItemDomainReview({
        capabilityKey: 'grant_eligibility_check',
        draftAction: { actionName: 'grant_eligibility_check', payload: {} },
      }),
    ).toBeNull();
  });

  it('parses proof-locked disbursements and blocks approval when proofValid is false', () => {
    const blocked = parseWorkItemDomainReview({
      capabilityKey: 'financials.disbursement',
      draftAction: {
        metadata: {
          payeeName: 'Oakwood Apartments LLC',
          residentReference: 'Maria G.',
          amountCents: 145000,
          fundName: 'Emergency Housing Fund',
          programName: 'Eviction Prevention',
          proofValid: false,
          dualApproverStatus: '1 of 2 approvals recorded',
        },
      },
    });

    expect(blocked).toEqual({
      kind: 'disbursement',
      payeeReference: 'Oakwood Apartments LLC (Maria G.)',
      amountLabel: '$1,450.00',
      fundSource: 'Emergency Housing Fund / Eviction Prevention',
      proofValid: false,
      dualApproverStatus: '1 of 2 approvals recorded',
    });
    expect(isDomainApproveBlocked(blocked)).toBe(true);

    const valid = parseWorkItemDomainReview({
      capabilityKey: 'assistance_request_approve',
      draftAction: {
        payload: {
          payeeName: 'Pacific Gas & Electric',
          amount: 320.5,
          fundName: 'Utility Relief Fund',
          proofValid: true,
        },
      },
    });
    expect(valid?.kind).toBe('disbursement');
    expect(isDomainApproveBlocked(valid)).toBe(false);
  });

  it('parses case actions and standing monitor proposals cleanly', () => {
    const caseReview = parseWorkItemDomainReview({
      capabilityKey: 'case_referral_create',
      draftAction: {
        payload: {
          summary: 'Refer household from Rapid Intake to Legal Aid Housing Clinic',
          confidentialityTier: 'dv_protected',
        },
      },
    });
    expect(caseReview).toEqual({
      kind: 'case_action',
      actionTypeLabel: 'Cross-program referral',
      summary: 'Refer household from Rapid Intake to Legal Aid Housing Clinic',
      confidentialityTier: 'dv_protected',
      confidentialityBadge: 'Confidentiality: DV protected',
    });

    const monitorReview = parseWorkItemDomainReview({
      capabilityKey: 'parameterized_monitor_propose',
      draftAction: {
        kind: 'phil_staged_action',
        taskAction: {
          target: 'parameterized_monitor_propose',
          args: {
            sourceStream: 'eligibility_receipts',
            predicateSummary: 'Expires within 14 days and household remains active',
            coalesceSeconds: 900,
            ttlExpiresAt: '2026-12-31',
            governanceLevel: 'Suggest',
          },
        },
      },
    });
    expect(monitorReview).toEqual({
      kind: 'monitor_proposal',
      sourceStream: 'eligibility_receipts',
      predicateSummary: 'Expires within 14 days and household remains active',
      coalesceWindow: '15 min',
      ttlExpiryDate: 'Dec 31, 2026',
      governanceLevel: 'Suggest',
    });
  });
});
