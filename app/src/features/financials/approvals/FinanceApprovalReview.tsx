import React, { useId, useState } from 'react';
import type { FinanceApprovalState, FinanceApprovalSubject } from '@api/domains/approvals';
import { ApprovalSnapshot } from './ApprovalSnapshot';
import { useFinanceApprovalReview } from './useFinanceApprovalReview';

interface Props {
  subject: FinanceApprovalSubject;
  onRecorded?: (state: FinanceApprovalState) => void | Promise<void>;
  onEdit?: (state: FinanceApprovalState) => void;
}
const buttonStyle = (disabled: boolean): React.CSSProperties => ({
  minHeight: 44,
  padding: '0.6rem 1rem',
  borderRadius: 10,
  border: '1px solid var(--ml-color-border-subtle, #ddd)',
  background: 'transparent',
  color: 'inherit',
  fontWeight: 700,
  opacity: disabled ? 0.5 : 1,
  cursor: disabled ? 'not-allowed' : 'pointer',
});

function ReviewBody({ subject, onRecorded, onEdit }: Props) {
  const { state, status, error, warning, reload, decide } = useFinanceApprovalReview(
    subject,
    onRecorded,
  );
  const [note, setNote] = useState('');
  const noteId = useId();
  const busy = status !== 'ready';
  const blocked =
    busy || Boolean(error || state?.block_reason || state?.actor_decision || state?.rejected);
  return (
    <div style={{ display: 'grid', gap: '1.25rem', color: 'inherit' }}>
      {status === 'loading' && <p role="status">Loading approval review…</p>}
      {error && <p role="alert">{error}</p>}
      {warning && <p role="alert">{warning}</p>}
      {state && (
        <>
          <ApprovalSnapshot content={state.content} />
          <section
            aria-label="Approval progress"
            style={{
              borderTop: '1px solid var(--ml-color-border-subtle, #ddd)',
              paddingTop: '1rem',
            }}
          >
            <p role="status" style={{ fontWeight: 700 }}>
              {state.approval_count} of {state.required_approvals} approvals
            </p>
            {state.rejected ? (
              <p>Rejected</p>
            ) : state.approved ? (
              <p>Approval requirement met</p>
            ) : (
              <p>Awaiting distinct human approvals</p>
            )}
            {state.block_reason && <p role="alert">{state.block_reason}</p>}
            {state.actor_decision && (
              <p>
                Your {state.actor_decision === 'approve' ? 'approval' : 'rejection'} is recorded for
                these details.
              </p>
            )}
          </section>
          <label htmlFor={noteId}>Reason for rejection</label>
          <textarea
            id={noteId}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={blocked}
            rows={2}
            maxLength={2000}
            style={{ width: '100%', boxSizing: 'border-box', padding: '0.75rem', font: 'inherit' }}
          />
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={blocked || state.approved}
              style={{
                ...buttonStyle(blocked || state.approved),
                background: 'var(--ml-color-accent-gold-soft, #f4f0e7)',
              }}
              onClick={() => void decide('approve', '')}
            >
              Approve
            </button>
            <button
              type="button"
              disabled={blocked || !note.trim()}
              style={buttonStyle(blocked || !note.trim())}
              onClick={() => void decide('reject', note)}
            >
              Reject
            </button>
            {status === 'saving' && <span role="status">Recording decision…</span>}
            {onEdit && (
              <button
                type="button"
                style={buttonStyle(busy || Boolean(error))}
                disabled={busy || Boolean(error)}
                onClick={() => onEdit(state)}
              >
                Edit details
              </button>
            )}
          </div>
        </>
      )}
      <button
        type="button"
        disabled={busy}
        style={{ ...buttonStyle(busy), justifySelf: 'start' }}
        onClick={() => {
          setNote('');
          void reload();
        }}
      >
        Reload review
      </button>
    </div>
  );
}

export function FinanceApprovalReview(props: Props) {
  const { nonprofitId, entityType, entityId } = props.subject;
  return <ReviewBody key={JSON.stringify([nonprofitId, entityType, entityId])} {...props} />;
}
