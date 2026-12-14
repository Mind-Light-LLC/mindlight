import { neutralGlass } from '@styles/accentGlass';
import React from 'react';

export type PhilArtifactApprovalStripProps = {
  showApprove?: boolean;
  approveLabel?: string;
  busy?: boolean;
  error?: string | null;
  onApprove?: () => void;
  onDismiss: () => void;
};

/** Shared approve / dismiss controls for Phil canvas artifact cards. */
export function PhilArtifactApprovalStrip({
  showApprove = true,
  approveLabel = 'Approve',
  busy = false,
  error = null,
  onApprove,
  onDismiss,
}: PhilArtifactApprovalStripProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: '0.25rem' }}>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {showApprove && onApprove ? (
          <button
            type="button"
            data-testid="phil-artifact-approve"
            disabled={busy}
            onClick={onApprove}
            style={{
              padding: '0.4rem 0.85rem',
              borderRadius: '8px',
              border: 'none',
              background: String(neutralGlass().background),
              color: '#fff',
              fontSize: '0.72rem',
              fontWeight: 800,
              cursor: busy ? 'wait' : 'pointer',
            }}
          >
            {busy ? 'Working…' : approveLabel}
          </button>
        ) : null}
        <button
          type="button"
          data-testid="phil-artifact-dismiss"
          disabled={busy}
          onClick={onDismiss}
          style={{
            padding: '0.4rem 0.85rem',
            borderRadius: '8px',
            border: '1px solid rgba(15,23,42,0.12)',
            background: 'transparent',
            color: 'var(--ml-color-text-primary, #64748b)',
            fontSize: '0.72rem',
            fontWeight: 700,
            cursor: busy ? 'wait' : 'pointer',
          }}
        >
          Dismiss
        </button>
      </div>
      {error ? (
        <div
          style={{
            fontSize: '0.72rem',
            color: 'var(--ml-color-danger-ink, #b91c1c)',
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      ) : null}
    </div>
  );
}
