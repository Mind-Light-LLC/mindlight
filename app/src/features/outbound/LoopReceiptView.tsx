import React, { useEffect, useState } from 'react';
import { coordinationLoopsApi, type CoordinationReceipt } from '@api';

const FONT = "'Manrope', sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, Menlo, monospace";

const PILL: React.CSSProperties = {
  display: 'inline-block',
  fontFamily: MONO,
  fontSize: '0.68rem',
  letterSpacing: '0.05em',
  textTransform: 'uppercase',
  padding: '0.15rem 0.5rem',
  borderRadius: 3,
  border: '1px solid var(--border-color, rgba(128,128,128,0.3))',
  color: 'var(--text-secondary, #555)',
};

const PRINCIPAL_LABEL: Record<string, string> = {
  org_member: 'the organization',
  external_actor: 'the outside person',
  system: 'the system',
  operator: 'an operator (bypass)',
};

function formatWhen(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * The verdict sentence. Reads the flags the ledger measured; never softens them.
 */
export function receiptVerdict(receipt: CoordinationReceipt): string {
  const c = receipt.completeness;
  if (c.counts_toward_gate) return 'Complete. Counts toward the infrastructure claim.';
  if (receipt.loop.bypassed) return 'Bypassed: an operator step was recorded. Does not count.';
  if (receipt.loop.platform_staff_acted) {
    return 'A Mind Light address acted for the organization. Does not count.';
  }
  if (receipt.loop.outcome === 'declined') return 'Declined by the organization. Nothing was sent.';
  if (receipt.loop.outcome === 'failed') return 'The send failed. The loop is still open.';
  if (c.steps_missing.length > 0) return `Open. Waiting on: ${c.steps_missing.join(', ')}.`;
  return 'Open.';
}

export interface LoopReceiptViewProps {
  loopId: string;
  onClose: () => void;
}

/**
 * The portable receipt for one loop, as the organization reads it. Fetched
 * through coordination_loop_receipt (membership checked in the function) and
 * rendered without interpretation: the verdict is the ledger's flags, the
 * evidence is every recorded step with who made it and through which door.
 * Export hands over the exact JSON the function returned.
 */
const LoopReceiptView = ({ loopId, onClose }: LoopReceiptViewProps) => {
  const [receipt, setReceipt] = useState<CoordinationReceipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [href, setHref] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void coordinationLoopsApi.receipt(loopId).then(({ data, error: loadError }) => {
      if (cancelled) return;
      if (loadError || !data) {
        setError('Could not load the receipt.');
        return;
      }
      setReceipt(data);
    });
    return () => {
      cancelled = true;
    };
  }, [loopId]);

  useEffect(() => {
    if (!receipt || typeof URL.createObjectURL !== 'function') return undefined;
    const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    setHref(url);
    return () => URL.revokeObjectURL(url);
  }, [receipt]);

  return (
    <section
      aria-label="Loop receipt"
      style={{
        fontFamily: FONT,
        border: '1px solid var(--border-color, rgba(128,128,128,0.25))',
        borderRadius: 12,
        padding: '1rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
        <h4 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-primary, #1a1a1a)' }}>
          Receipt
        </h4>
        <button
          type="button"
          onClick={onClose}
          style={{ background: 'none', border: 0, cursor: 'pointer', fontFamily: FONT }}
        >
          Close
        </button>
      </div>

      {error && (
        <div role="alert" style={{ color: 'var(--text-danger, #b91c1c)', fontSize: '0.85rem' }}>
          {error}
        </div>
      )}
      {!receipt && !error && (
        <p style={{ margin: 0, color: 'var(--text-secondary, #666)' }}>Loading the receipt...</p>
      )}

      {receipt && (
        <>
          <p
            role="status"
            style={{ margin: 0, fontWeight: 700, color: 'var(--text-primary, #1a1a1a)' }}
          >
            {receiptVerdict(receipt)}
          </p>
          <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary, #666)' }}>
            {receipt.principal.proposer?.name ?? 'Someone'} asked{' '}
            {formatWhen(receipt.principal.proposer?.proposed_at)}
            {receipt.principal.decided_by?.name
              ? `; ${receipt.principal.decided_by.name} decided`
              : ''}
            {receipt.principal.approved_by?.name
              ? `; ${receipt.principal.approved_by.name} approved`
              : ''}
            {receipt.action?.provider_message_id
              ? `; provider acknowledged ${receipt.action.provider_message_id}`
              : ''}
            .
          </p>
          <ol style={{ margin: 0, paddingLeft: '1.2rem', display: 'grid', gap: '0.35rem' }}>
            {receipt.evidence.map((step) => (
              <li
                key={`${step.seq}-${step.step}-${step.recorded_at}`}
                style={{ fontSize: '0.85rem', color: 'var(--text-primary, #1a1a1a)' }}
              >
                <span style={PILL}>{step.step}</span>{' '}
                <span>{PRINCIPAL_LABEL[step.principal_kind] ?? step.principal_kind}</span>
                {step.door ? (
                  <span style={{ color: 'var(--text-secondary, #666)' }}> via {step.door}</span>
                ) : null}
                {step.clock !== null ? (
                  <span style={{ color: 'var(--text-secondary, #666)' }}>
                    {' '}
                    · clock {step.clock}
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
          {receipt.completeness.steps_missing.length > 0 && (
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary, #666)' }}>
              Not yet recorded: {receipt.completeness.steps_missing.join(', ')}.
            </p>
          )}
          {href && (
            <a
              href={href}
              download={`coordination-receipt-${receipt.loop.id}.json`}
              style={{ fontSize: '0.85rem', fontWeight: 700, alignSelf: 'flex-start' }}
            >
              Export receipt (JSON)
            </a>
          )}
        </>
      )}
    </section>
  );
};

export default LoopReceiptView;
