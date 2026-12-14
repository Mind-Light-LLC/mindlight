import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WorkItemDomainReviewApp } from './WorkItemDomainReviewApp';
import {
  CONFIDENTIAL_WALLET_SUPPRESSED_BADGE,
  PROOF_BLOCKED_BADGE,
  PROOF_VALID_BADGE,
} from './reviewAppModel';

describe('WorkItemDomainReviewApp', () => {
  it('renders VerificationReviewCard with confidential Wallet pass suppression and inline toggle', () => {
    render(
      <WorkItemDomainReviewApp
        review={{
          kind: 'verification',
          residentLabel: 'Maria G.',
          incomeBand: '<= 50% AMI',
          householdSize: 3,
          verificationSource: 'bank',
          goodThroughDate: 'May 22, 2027',
          receiptHashPrefix: '9f86d08188',
          confidentialCase: true,
        }}
        mode="inline"
      />,
    );

    expect(screen.getByText('Maria G.')).toBeInTheDocument();
    expect(screen.getByText('<= 50% AMI')).toBeInTheDocument();
    expect(screen.getByText('3 people')).toBeInTheDocument();
    expect(screen.getByText('Bank')).toBeInTheDocument();
    expect(screen.getByText('May 22, 2027')).toBeInTheDocument();
    expect(screen.getByText('9f86d08188')).toBeInTheDocument();
    expect(screen.getByText(CONFIDENTIAL_WALLET_SUPPRESSED_BADGE)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hide review details' }));
    expect(screen.queryByTestId('review-card-verification')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show review details' }));
    expect(screen.getByTestId('review-card-verification')).toBeInTheDocument();
  });

  it('renders DisbursementReviewCard proof-lock badges for valid and blocked proof states', () => {
    const { rerender } = render(
      <WorkItemDomainReviewApp
        review={{
          kind: 'disbursement',
          payeeReference: 'Oakwood Apartments LLC (Maria G.)',
          amountLabel: '$1,450.00',
          fundSource: 'Emergency Housing Fund',
          proofValid: true,
          dualApproverStatus: '1 of 2 approvals recorded',
        }}
        mode="sheet"
      />,
    );
    expect(screen.getByText(PROOF_VALID_BADGE)).toBeInTheDocument();

    rerender(
      <WorkItemDomainReviewApp
        review={{
          kind: 'disbursement',
          payeeReference: 'Oakwood Apartments LLC (Maria G.)',
          amountLabel: '$1,450.00',
          fundSource: 'Emergency Housing Fund',
          proofValid: false,
          dualApproverStatus: 'Dual approval required (awaiting second approver)',
        }}
        mode="sheet"
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(PROOF_BLOCKED_BADGE);
  });

  it('renders CaseActionReviewCard and MonitorProposalReviewCard in sheet mode', () => {
    const { rerender } = render(
      <WorkItemDomainReviewApp
        review={{
          kind: 'case_action',
          actionTypeLabel: 'Case intake',
          summary: 'Enroll Devon K. into Transitional Housing stage Intake Complete',
          confidentialityTier: 'confidential',
          confidentialityBadge: 'Confidentiality: Restricted case',
        }}
        mode="sheet"
      />,
    );
    expect(screen.getByText('Confidentiality: Restricted case')).toBeInTheDocument();
    expect(screen.getByText(/Enroll Devon K\./)).toBeInTheDocument();

    rerender(
      <WorkItemDomainReviewApp
        review={{
          kind: 'monitor_proposal',
          sourceStream: 'donations',
          predicateSummary: 'Gift amount >= $5,000 without acknowledgment',
          coalesceWindow: '30 min',
          ttlExpiryDate: 'Dec 15, 2026',
          governanceLevel: 'Approve',
        }}
        mode="sheet"
      />,
    );
    expect(screen.getByText('Governance: Approve')).toBeInTheDocument();
    expect(screen.getByText('donations')).toBeInTheDocument();
    expect(screen.getByText('30 min')).toBeInTheDocument();
    expect(screen.getByText('Dec 15, 2026')).toBeInTheDocument();
  });
});
