import React, { useState, type CSSProperties } from 'react';
import { outboundApprovalApi, type OutboundMessageRow } from '@api';

const FONT = "'Manrope', sans-serif";
const ACCENT = 'var(--ml-accent-gold, #D4AF37)';

const KIND_LABELS: Record<OutboundMessageRow['kind'], string> = {
  donor_thank_you: 'Donor thank-you',
  donor_update: 'Donor update',
  volunteer_confirmation: 'Volunteer confirmation',
};

/** Which linked record will resolve the recipient at send time. */
function recipientLabel(message: OutboundMessageRow): string {
  if (message.profile_id) return 'Linked profile';
  if (message.crm_contact_id) return 'Linked contact';
  if (message.donation_id) return 'Donor on the linked gift';
  if (message.signup_id) return 'Volunteer on the linked signup';
  return 'No recipient linked';
}

const CARD_STYLE: CSSProperties = {
  border: '1px solid var(--border-color, rgba(128,128,128,0.25))',
  borderRadius: '12px',
  padding: '1rem 1.25rem',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.75rem',
  fontFamily: FONT,
  background: 'var(--surface-raised, transparent)',
};

const LABEL_STYLE: CSSProperties = {
  fontSize: '0.75rem',
  fontWeight: 700,
  color: 'var(--text-secondary, #666)',
  textTransform: 'uppercase' as const,
  letterSpacing: '0.04em',
};

const INPUT_STYLE: CSSProperties = {
  width: '100%',
  fontFamily: FONT,
  fontSize: '0.9rem',
  color: 'var(--text-primary, #1a1a1a)',
  background: 'var(--surface-base, transparent)',
  border: '1px solid var(--border-color, rgba(128,128,128,0.3))',
  borderRadius: '8px',
  padding: '0.5rem 0.65rem',
};

export interface OutboundApprovalCardProps {
  message: OutboundMessageRow;
  nonprofitId: string;
  /** Called after any successful transition so the queue can refresh. */
  onChanged: () => void;
}

/**
 * The outbound approval card: the human half of the fabric's proposal
 * lifecycle. The draft is editable in place (what you approve is exactly what
 * sends), the approver is stamped server-side from the session, and consent,
 * suppression, and the From lock are enforced by the relay at send. A blocked
 * send comes back here as a failed card with the reason, never a silent skip.
 */
const OutboundApprovalCard = ({ message, nonprofitId, onChanged }: OutboundApprovalCardProps) => {
  const [subject, setSubject] = useState(message.subject);
  const [body, setBody] = useState(message.body);
  const [busy, setBusy] = useState<'approve' | 'cancel' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sendFailure =
    message.status === 'failed'
      ? ((message.provenance?.send as { detail?: string } | undefined)?.detail ?? 'Send failed.')
      : null;

  const runAction = async (which: 'approve' | 'cancel') => {
    setBusy(which);
    setError(null);
    const { error: actionError } =
      which === 'approve'
        ? await outboundApprovalApi.approveAndSend({
            nonprofitId,
            messageId: message.id,
            subject,
            body,
          })
        : await outboundApprovalApi.cancel({ nonprofitId, messageId: message.id });
    setBusy(null);
    if (actionError) {
      setError(typeof actionError === 'string' ? actionError : 'The action did not complete.');
      return;
    }
    onChanged();
  };

  return (
    <div style={CARD_STYLE} data-testid={`outbound-card-${message.id}`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ ...LABEL_STYLE, color: ACCENT }}>{KIND_LABELS[message.kind]}</span>
        <span style={LABEL_STYLE}>{recipientLabel(message)}</span>
      </div>

      {sendFailure && (
        <div role="alert" style={{ fontSize: '0.85rem', color: 'var(--text-danger, #b91c1c)' }}>
          {sendFailure}
        </div>
      )}

      <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
        <span style={LABEL_STYLE}>Subject</span>
        <input
          style={INPUT_STYLE}
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          disabled={busy !== null}
        />
      </label>

      <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
        <span style={LABEL_STYLE}>Message</span>
        <textarea
          style={{ ...INPUT_STYLE, minHeight: '7rem', resize: 'vertical' as const }}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          disabled={busy !== null}
        />
      </label>

      <details>
        <summary style={{ ...LABEL_STYLE, cursor: 'pointer' }}>What grounded this draft</summary>
        <pre
          style={{
            fontSize: '0.75rem',
            overflowX: 'auto',
            color: 'var(--text-secondary, #666)',
            margin: '0.5rem 0 0',
          }}
        >
          {JSON.stringify(message.provenance, null, 2)}
        </pre>
      </details>

      {error && (
        <div role="alert" style={{ fontSize: '0.85rem', color: 'var(--text-danger, #b91c1c)' }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
        <button
          type="button"
          onClick={() => runAction('approve')}
          disabled={busy !== null}
          style={{
            fontFamily: FONT,
            fontWeight: 700,
            fontSize: '0.9rem',
            padding: '0.5rem 1rem',
            borderRadius: '999px',
            border: 'none',
            cursor: busy ? 'default' : 'pointer',
            background: ACCENT,
            color: '#1a1a1a',
          }}
        >
          {busy === 'approve' ? 'Sending...' : 'Approve and send'}
        </button>
        <button
          type="button"
          onClick={() => runAction('cancel')}
          disabled={busy !== null}
          style={{
            fontFamily: FONT,
            fontWeight: 600,
            fontSize: '0.9rem',
            padding: '0.5rem 1rem',
            borderRadius: '999px',
            border: '1px solid var(--border-color, rgba(128,128,128,0.3))',
            background: 'transparent',
            color: 'var(--text-secondary, #666)',
            cursor: busy ? 'default' : 'pointer',
          }}
        >
          {busy === 'cancel' ? 'Cancelling...' : 'Cancel'}
        </button>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary, #666)' }}>
          Consent and suppression are checked at send; you are recorded as the approver.
        </span>
      </div>
    </div>
  );
};

export default OutboundApprovalCard;
