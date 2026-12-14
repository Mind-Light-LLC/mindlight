/**
 * Accessible payment review modal obeying DR-008 (Modal contract).
 * Enforces Proof-Lock and second-approver rules: blocked or self-requested payments cannot leave.
 */
import type { CSSProperties } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Modal } from '@components/ui/Modal';
import { V8Pill, v8Faces } from '@features/widgets';
import type { DisbursementRequestRowView } from './disbursementsGuards';

interface ReviewPaymentsModalProps {
  isOpen: boolean;
  onClose: () => void;
  rows: readonly DisbursementRequestRowView[];
  approvingId: string | null;
  actionError: string | null;
  focusedRequestId?: string | null;
  onApprove: (requestId: string) => void | Promise<boolean>;
}

const flexBetween: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: '0.5rem',
};

export function ReviewPaymentsModal({
  isOpen,
  onClose,
  rows,
  approvingId,
  actionError,
  focusedRequestId = null,
  onApprove,
}: ReviewPaymentsModalProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} size="lg">
      <Modal.Header
        title="Review client disbursements"
        subtitle="Every assistance payment requires valid proof, a complete case file, a verified W-9, and a Finance approver other than the requester."
        icon={ShieldCheck}
        onClose={onClose}
      />
      <Modal.Body>
        <div style={{ display: 'grid', gap: '0.85rem' }}>
          {actionError ? (
            <p
              role="alert"
              style={{
                margin: 0,
                padding: '0.65rem 0.85rem',
                borderRadius: 10,
                border: '1px solid var(--ml-color-border-strong)',
                color: 'var(--ml-color-text-primary)',
                fontWeight: 600,
              }}
            >
              {actionError}
            </p>
          ) : null}

          {rows.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--ml-color-text-muted)' }}>
              No staged client disbursement requests are waiting for review.
            </p>
          ) : (
            <div
              role="list"
              aria-label="Staged disbursement requests"
              style={{ display: 'grid', gap: '0.75rem' }}
            >
              {rows.map((row) => {
                const busy = approvingId === row.id;
                const disabled = busy || !row.canRelease;
                const focused = focusedRequestId === row.id;
                return (
                  <div
                    key={row.id}
                    role="listitem"
                    aria-current={focused ? 'true' : undefined}
                    data-focused={focused ? 'true' : undefined}
                    data-testid={`review-payment-row-${row.id}`}
                    style={{
                      display: 'grid',
                      gap: '0.55rem',
                      padding: '0.85rem 1rem',
                      borderRadius: 12,
                      border: focused
                        ? '2px solid var(--ml-color-border-strong)'
                        : '1px solid var(--ml-color-border-subtle)',
                      background: 'var(--ml-color-surface-elevated)',
                    }}
                  >
                    <div style={flexBetween}>
                      <strong style={{ color: 'var(--ml-color-text-primary)' }}>
                        {row.payeeForResident}
                      </strong>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <strong style={{ color: 'var(--ml-color-text-primary)' }}>
                          {row.amountFormatted}
                        </strong>
                        <V8Pill ok={row.lockState === 'ready'}>{row.lockChipLabel}</V8Pill>
                      </div>
                    </div>

                    <div
                      style={{
                        ...flexBetween,
                        fontSize: '0.84rem',
                        color: 'var(--ml-color-text-muted)',
                      }}
                    >
                      <span>
                        {`${row.fundName} · Requested by ${row.requesterName ?? row.requesterInitials} · ${row.proofOrBlockText}`}
                      </span>
                      <button
                        type="button"
                        disabled={disabled}
                        className={v8Faces.v8Btn}
                        data-testid={`approve-disbursement-${row.id}`}
                        onClick={() => void onApprove(row.id)}
                      >
                        {busy ? 'Approving...' : row.canRelease ? 'Approve payment' : 'Locked'}
                      </button>
                    </div>

                    {row.releaseBlockedReason ? (
                      <p
                        style={{
                          margin: 0,
                          fontSize: '0.78rem',
                          color: 'var(--ml-color-text-muted)',
                        }}
                      >
                        {row.releaseBlockedReason}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal.Body>
      <Modal.Footer align="end">
        <button type="button" className={v8Faces.v8Btn} onClick={onClose}>
          Close
        </button>
      </Modal.Footer>
    </Modal>
  );
}
