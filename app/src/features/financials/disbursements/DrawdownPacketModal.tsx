/**
 * Accessible drawdown packet modal obeying DR-008 (Modal contract).
 * Shows receipt-backed reimbursement totals and cryptographic receipt references without resident PII.
 */
import type { CSSProperties } from 'react';
import { FileCheck2 } from 'lucide-react';
import { Modal } from '@components/ui/Modal';
import { v8Faces, v8Usd } from '@features/widgets';
import type { ProofBackedFundRowView } from './disbursementsGuards';

const RECEIPT_HASH_PREVIEW_MAX = 6;

interface DrawdownPacketModalProps {
  isOpen: boolean;
  onClose: () => void;
  amountDollars: number;
  dueLabel: string;
  receiptBackedCount: number;
  excludedUnbackedCount: number;
  receiptHashes: readonly string[];
  funds: readonly ProofBackedFundRowView[];
}

const sectionBoxStyle: CSSProperties = {
  padding: '0.85rem 1rem',
  borderRadius: 12,
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-surface-elevated)',
  display: 'grid',
  gap: '0.45rem',
};
const mutedSm: CSSProperties = { fontSize: '0.8rem', color: 'var(--ml-color-text-muted)' };
const headingSm: CSSProperties = { fontSize: '0.85rem', color: 'var(--ml-color-text-primary)' };

export function DrawdownPacketModal({
  isOpen,
  onClose,
  amountDollars,
  dueLabel,
  receiptBackedCount,
  excludedUnbackedCount,
  receiptHashes,
  funds,
}: DrawdownPacketModalProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} size="md">
      <Modal.Header
        title="Funder drawdown packet"
        subtitle="Compiled from approved, non-expired eligibility receipts only. Resident income and bank details are never included."
        icon={FileCheck2}
        onClose={onClose}
      />
      <Modal.Body>
        <div style={{ display: 'grid', gap: '0.85rem' }}>
          <div style={sectionBoxStyle}>
            <div
              style={{
                fontSize: '1.35rem',
                fontWeight: 700,
                color: 'var(--ml-color-text-primary)',
              }}
            >
              {v8Usd(amountDollars)}
            </div>
            <div style={{ ...mutedSm, fontSize: '0.86rem' }}>
              {`${receiptBackedCount} receipt-backed ${receiptBackedCount === 1 ? 'payment' : 'payments'} · Due ${dueLabel}`}
            </div>
            {excludedUnbackedCount > 0 ? (
              <div style={mutedSm}>
                {`${excludedUnbackedCount} unbacked ${excludedUnbackedCount === 1 ? 'payment' : 'payments'} excluded from reimbursement`}
              </div>
            ) : null}
          </div>

          {funds.length > 0 ? (
            <div style={sectionBoxStyle}>
              <strong style={headingSm}>Restricted fund coverage</strong>
              {funds.map((fund) => (
                <div
                  key={fund.fundId}
                  style={{
                    ...mutedSm,
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.84rem',
                  }}
                >
                  <span>{fund.fundName}</span>
                  <span>{`${v8Usd(fund.spentDollars)} (${fund.proofBackedPercent}% proof-backed)`}</span>
                </div>
              ))}
            </div>
          ) : null}

          <div style={sectionBoxStyle}>
            <strong style={headingSm}>Verification receipt hashes</strong>
            {receiptHashes.length === 0 ? (
              <span style={mutedSm}>No approved receipt hashes queued for this drawdown yet.</span>
            ) : (
              <>
                <ul style={{ ...mutedSm, margin: 0, paddingLeft: '1.1rem' }}>
                  {receiptHashes.slice(0, RECEIPT_HASH_PREVIEW_MAX).map((hash) => (
                    <li key={hash}>
                      <code>
                        {hash.length > 20 ? `${hash.slice(0, 12)}...${hash.slice(-6)}` : hash}
                      </code>
                    </li>
                  ))}
                </ul>
                {receiptHashes.length > RECEIPT_HASH_PREVIEW_MAX ? (
                  <span style={mutedSm}>
                    {`and ${receiptHashes.length - RECEIPT_HASH_PREVIEW_MAX} more approved receipt hashes in the Auditing inspector bundle`}
                  </span>
                ) : null}
              </>
            )}
          </div>
        </div>
      </Modal.Body>
      <Modal.Footer align="end">
        <button type="button" className={v8Faces.v8Btn} onClick={onClose}>
          Close packet
        </button>
      </Modal.Footer>
    </Modal>
  );
}
