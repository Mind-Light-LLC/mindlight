import React from 'react';

/**
 * The "suggest a better answer" rewrite capture, split out of
 * `PhilMessageFeedback` (2026-08-04) when that file crossed the 300 effective
 * line target. It is a self-contained textarea plus its submit/cancel pair; the
 * parent owns the state and the write.
 *
 * The captured rewrite is the richest training signal in the loop: the
 * preference miner turns each one into a chosen-vs-rejected pair (chosen = the
 * human rewrite, rejected = Phil's draft).
 */

interface FeedbackEditorProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  submitting: boolean;
  error: string | null;
}

export function FeedbackEditor({
  value,
  onChange,
  onSubmit,
  onCancel,
  submitting,
  error,
}: FeedbackEditorProps) {
  const canSend = value.trim().length > 0 && !submitting;
  return (
    <div
      style={{
        marginTop: '0.4rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.35rem',
      }}
    >
      <textarea
        data-testid="phil-feedback-edit-textarea"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Write what Phil should have said…"
        rows={3}
        aria-label="What Phil should have said"
        style={{
          width: '100%',
          resize: 'vertical',
          borderRadius: '8px',
          border: '1px solid var(--ml-color-border-strong, rgba(148, 163, 184, 0.5))',
          background: 'var(--ml-color-bg-muted, rgba(148, 163, 184, 0.08))',
          padding: '0.5rem 0.6rem',
          fontSize: '0.8rem',
          fontFamily: 'inherit',
          color: 'inherit',
        }}
      />
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <span style={{ fontSize: '0.68rem', color: 'var(--ml-color-text-muted, #9CA3AF)' }}>
          Trains Phil over time. It won&apos;t change the answer above.
        </span>
        <div style={{ display: 'flex', gap: '0.35rem' }}>
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            style={{
              background: 'none',
              border: 'none',
              padding: '0.25rem 0.5rem',
              cursor: submitting ? 'default' : 'pointer',
              color: 'var(--ml-color-text-muted, #9CA3AF)',
              fontSize: '0.72rem',
              borderRadius: '6px',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="phil-feedback-edit-submit"
            onClick={onSubmit}
            disabled={!canSend}
            style={{
              background: canSend
                ? 'color-mix(in srgb, var(--ml-color-success, #047857) 12%, transparent)'
                : 'var(--ml-color-bg-muted, rgba(148, 163, 184, 0.12))',
              border:
                '1px solid color-mix(in srgb, var(--ml-color-success, #047857) 25%, transparent)',
              padding: '0.25rem 0.7rem',
              cursor: canSend ? 'pointer' : 'default',
              color: canSend
                ? 'var(--ml-color-success, #047857)'
                : 'var(--ml-color-text-muted, #9CA3AF)',
              fontSize: '0.72rem',
              fontWeight: 500,
              borderRadius: '6px',
              opacity: submitting ? 0.6 : 1,
            }}
          >
            {submitting ? 'Saving…' : 'Submit suggestion'}
          </button>
        </div>
      </div>
      {error && (
        <span
          data-testid="phil-feedback-edit-error"
          style={{
            fontSize: '0.7rem',
            color: 'var(--ml-color-danger-ink, #991B1B)',
          }}
        >
          {error}
        </span>
      )}
    </div>
  );
}
