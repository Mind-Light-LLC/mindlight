import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  CaseActionReviewCard,
  DisbursementReviewCard,
  MonitorProposalReviewCard,
  VerificationReviewCard,
} from './reviewAppCards';

describe('reviewAppCards', () => {
  it('renders VerificationReviewCard for both payroll and single-person households', () => {
    render(
      <VerificationReviewCard
        review={{
          kind: 'verification',
          residentLabel: 'Devon K.',
          incomeBand: '<= 30% AMI',
          householdSize: 1,
          verificationSource: 'payroll',
          goodThroughDate: 'Jun 30, 2027',
          receiptHashPrefix: 'abcdef0123',
          confidentialCase: false,
        }}
      />,
    );

    expect(screen.getByText('Devon K.')).toBeInTheDocument();
    expect(screen.getByText('1 person')).toBeInTheDocument();
    expect(screen.getByText('Payroll')).toBeInTheDocument();
    expect(screen.queryByTestId('verification-confidential-badge')).toBeNull();
  });

  it('renders DisbursementReviewCard, CaseActionReviewCard, and MonitorProposalReviewCard variants', () => {
    const { rerender } = render(
      <DisbursementReviewCard
        review={{
          kind: 'disbursement',
          payeeReference: 'Bay Area Water Utility',
          amountLabel: '$210.00',
          fundSource: 'Utility Relief',
          proofValid: true,
          dualApproverStatus: '2 of 2 approvals recorded',
        }}
      />,
    );
    expect(screen.getByText('Valid proof on record')).toBeInTheDocument();

    rerender(
      <CaseActionReviewCard
        review={{
          kind: 'case_action',
          actionTypeLabel: 'Stage progression',
          summary: 'Advance stage from Intake to Housing Placement',
          confidentialityTier: 'standard',
          confidentialityBadge: 'Confidentiality: Standard team',
        }}
      />,
    );
    expect(screen.getByText('Confidentiality: Standard team')).toBeInTheDocument();

    rerender(
      <MonitorProposalReviewCard
        review={{
          kind: 'monitor_proposal',
          sourceStream: 'grant_milestones',
          predicateSummary: 'Due date within 7 days',
          coalesceWindow: '60 min',
          ttlExpiryDate: '30 days',
          governanceLevel: 'Auto',
        }}
      />,
    );
    expect(screen.getByText('Governance: Auto')).toBeInTheDocument();
  });
});
