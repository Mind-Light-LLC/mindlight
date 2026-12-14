import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReviewPaymentsModal } from './ReviewPaymentsModal';
import type { DisbursementRequestRowView } from './disbursementsGuards';

const readyRow: DisbursementRequestRowView = {
  id: 'req-ready',
  payeeName: 'Oak Properties',
  residentLabel: 'Delgado',
  payeeForResident: 'Oak Properties for Delgado',
  amountCents: 150000,
  amountFormatted: '$1,500',
  fundName: 'Rent Relief Fund',
  status: 'submitted',
  lockState: 'ready',
  lockChipLabel: 'Ready',
  proofOrBlockText: 'Proof valid through May 15, 2027',
  blockingReasons: [],
  requestedBy: 'u-worker',
  requesterName: 'Casey Worker',
  requesterInitials: 'CW',
  selfApprovalBlocked: false,
  canRelease: true,
  releaseBlockedReason: null,
};

const blockedRow: DisbursementRequestRowView = {
  ...readyRow,
  id: 'req-blocked',
  residentLabel: 'Confidential household',
  payeeForResident: 'PG&E for Confidential household',
  amountFormatted: '$420',
  lockState: 'blocked',
  lockChipLabel: 'Blocked',
  proofOrBlockText: 'Missing payee W-9',
  blockingReasons: ['missing_payee_w9'],
  canRelease: false,
  releaseBlockedReason: 'Blocked: Missing payee W-9',
};

const selfRow: DisbursementRequestRowView = {
  ...readyRow,
  id: 'req-self',
  payeeForResident: 'East Bay Water for Rivera',
  selfApprovalBlocked: true,
  canRelease: false,
  releaseBlockedReason: 'Second approver required: requester cannot approve',
};

describe('ReviewPaymentsModal', () => {
  it('renders accessible dialog, disables blocked and self-requested payments, and approves ready payment', () => {
    const onApprove = vi.fn();
    const onClose = vi.fn();

    render(
      <ReviewPaymentsModal
        isOpen={true}
        onClose={onClose}
        rows={[readyRow, blockedRow, selfRow]}
        approvingId={null}
        actionError={null}
        focusedRequestId="req-ready"
        onApprove={onApprove}
      />,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Review client disbursements')).toBeInTheDocument();
    expect(screen.getByTestId('review-payment-row-req-ready')).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(screen.getAllByText(/Requested by Casey Worker/).length).toBeGreaterThan(0);

    const readyBtn = screen.getByTestId('approve-disbursement-req-ready');
    const blockedBtn = screen.getByTestId('approve-disbursement-req-blocked');
    const selfBtn = screen.getByTestId('approve-disbursement-req-self');

    expect(readyBtn).not.toBeDisabled();
    expect(blockedBtn).toBeDisabled();
    expect(selfBtn).toBeDisabled();
    expect(
      screen.getByText('Second approver required: requester cannot approve'),
    ).toBeInTheDocument();

    fireEvent.click(readyBtn);
    expect(onApprove).toHaveBeenCalledWith('req-ready');
  });
});
