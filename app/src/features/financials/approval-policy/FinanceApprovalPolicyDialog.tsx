import React from 'react';
import { Modal } from '@components/ui/Modal';
import FinanceApprovalPolicyPanel from './FinanceApprovalPolicyPanel';
import { policyStyles } from './policyStyles';

export default function FinanceApprovalPolicyDialog({
  nonprofitId,
  onClose,
}: {
  nonprofitId: string;
  onClose: () => void;
}) {
  return (
    <Modal isOpen onClose={onClose} size="md" aria-label="Approval rules">
      <Modal.Header title="Approval rules" onClose={onClose} />
      <Modal.Body padding="md">
        <FinanceApprovalPolicyPanel nonprofitId={nonprofitId} />
      </Modal.Body>
      <Modal.Footer align="end">
        <button type="button" style={policyStyles.button} onClick={onClose}>
          Close
        </button>
      </Modal.Footer>
    </Modal>
  );
}
