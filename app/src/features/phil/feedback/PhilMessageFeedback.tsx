import React, { useCallback, useState } from 'react';
import { ThumbsUp, ThumbsDown, Check, Pencil } from 'lucide-react';
import { useOrgFeatureFlag } from '@features/feature-flags';
import { FeedbackEditor } from './PhilFeedbackEditor';
import {
  writePhilFeedback,
  type PhilFeedbackRating,
  type PhilFeedbackTag,
} from './philFeedbackApi';

interface PhilMessageFeedbackProps {
  nonprofitId: string | null | undefined;
  assistantRunId?: string | null;
  conversationId?: string | null;
  messageId?: string | null;
  /**
   * Class for the row's own wrapper. The chat body passes its turn-scoped
   * `affordance` class so the row is revealed on hover or keyboard focus of the
   * turn rather than shouting under every answer forever.
   */
  className?: string;
}

type EditStatus = 'idle' | 'submitting' | 'submitted' | 'error';

/**
 * Minimal thumbs-up / thumbs-down affordance for a Phil assistant message,
 * plus an optional "suggest a better answer" edit capture.
 *
 * Signal-only: writes to `phil_feedback` and does **nothing** to alter live
 * responses. Rows may include `assistant_run_id` for downstream analytics.
 *
 * The edit affordance captures a human's rewrite of Phil's answer as
 * `edit_applied_text` (paired with rating 0). That is the richest training
 * signal in the loop: the preference miner turns each captured edit into a
 * chosen-vs-rejected pair (chosen = the human rewrite, rejected = Phil's
 * draft). It is optional and quiet — never a required step.
 */
export function PhilMessageFeedback({
  nonprofitId,
  assistantRunId,
  conversationId,
  messageId,
  className,
}: PhilMessageFeedbackProps) {
  const [submittedRating, setSubmittedRating] = useState<PhilFeedbackRating | null>(null);
  const [submitting, setSubmitting] = useState<PhilFeedbackRating | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editText, setEditText] = useState('');
  const [editStatus, setEditStatus] = useState<EditStatus>('idle');
  const [editError, setEditError] = useState<string | null>(null);

  const canSubmit = Boolean(nonprofitId) && Boolean(assistantRunId || conversationId || messageId);
  // Off until org_feature_flags says phil.training_consent is on. Same flag the miners read.
  const trainingConsent = useOrgFeatureFlag('phil.training_consent', nonprofitId);
  const suggestTitle = trainingConsent
    ? 'Suggest a better answer. With training consent on, this can help improve Phil after personal information is removed. It will not change the answer above.'
    : 'Suggest a better answer. This is saved for your workspace and is not used to train Phil. It will not change the answer above.';
  const thanksLabel = trainingConsent
    ? 'Thanks. Phil can learn from this.'
    : 'Thanks. Saved for your workspace, not used to train Phil.';

  const handleRate = useCallback(
    async (rating: PhilFeedbackRating, tag?: PhilFeedbackTag) => {
      if (!canSubmit || !nonprofitId || submittedRating !== null || submitting !== null) return;
      setSubmitting(rating);
      setError(null);
      const result = await writePhilFeedback({
        nonprofitId,
        assistantRunId: assistantRunId ?? null,
        conversationId: conversationId ?? null,
        messageId: messageId ?? null,
        rating,
        tag: tag ?? null,
      });
      setSubmitting(null);
      if (result.ok) {
        setSubmittedRating(rating);
      } else {
        setError(result.error || 'Could not record feedback.');
      }
    },
    [
      canSubmit,
      nonprofitId,
      assistantRunId,
      conversationId,
      messageId,
      submittedRating,
      submitting,
    ],
  );

  const handleEditSubmit = useCallback(async () => {
    const text = editText.trim();
    if (!canSubmit || !nonprofitId || !text || editStatus === 'submitting') return;
    setEditStatus('submitting');
    setEditError(null);
    // Rating 0: the correction itself is the signal, not a thumb. The miner
    // pairs `edit_applied_text` against Phil's draft regardless of rating.
    const result = await writePhilFeedback({
      nonprofitId,
      assistantRunId: assistantRunId ?? null,
      conversationId: conversationId ?? null,
      messageId: messageId ?? null,
      rating: 0,
      tag: 'correctness',
      editAppliedText: text,
    });
    if (result.ok) {
      setEditStatus('submitted');
      setEditorOpen(false);
    } else {
      setEditStatus('error');
      setEditError(result.error || 'Could not save your suggestion.');
    }
  }, [canSubmit, nonprofitId, assistantRunId, conversationId, messageId, editText, editStatus]);

  if (!canSubmit) return null;

  const rated = submittedRating !== null || editStatus === 'submitted' || editorOpen;

  return (
    <div
      className={className}
      data-rated={rated ? 'true' : 'false'}
      data-testid="phil-message-feedback"
      style={{ width: '100%', marginTop: '0.35rem' }}
    >
      <div
        role="group"
        aria-label="Rate this response"
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'center',
          gap: '0.35rem',
          padding: '0.1rem 0',
          fontSize: '0.7rem',
          color: 'var(--ml-color-text-muted, #9CA3AF)',
        }}
      >
        {editStatus !== 'submitted' && (
          <button
            type="button"
            data-testid="phil-feedback-edit-toggle"
            onClick={() => setEditorOpen((open) => !open)}
            aria-expanded={editorOpen}
            title={suggestTitle}
            style={{
              background: 'none',
              border: 'none',
              padding: '0.15rem 0.3rem',
              cursor: 'pointer',
              color: 'var(--ml-color-text-muted, #9CA3AF)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
              fontSize: '0.7rem',
              borderRadius: '6px',
            }}
          >
            <Pencil size={12} />
            Suggest a better answer
          </button>
        )}
        {editStatus === 'submitted' && (
          <span
            data-testid="phil-feedback-edit-thanks"
            style={{
              color: 'var(--ml-color-success-ink, #047857)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
          >
            <Check size={12} /> {thanksLabel}
          </span>
        )}
        <FeedbackButton
          active={submittedRating === 1}
          pending={submitting === 1}
          disabled={submittedRating !== null}
          aria-label="Thumbs up"
          onClick={() => void handleRate(1)}
        >
          {submittedRating === 1 ? <Check size={13} /> : <ThumbsUp size={13} />}
        </FeedbackButton>
        <FeedbackButton
          active={submittedRating === -1}
          pending={submitting === -1}
          disabled={submittedRating !== null}
          aria-label="Thumbs down"
          onClick={() => void handleRate(-1)}
        >
          {submittedRating === -1 ? <Check size={13} /> : <ThumbsDown size={13} />}
        </FeedbackButton>
        {error && (
          <span
            style={{
              marginLeft: '0.35rem',
              color: 'var(--ml-color-danger-ink, #991B1B)',
            }}
            title={error}
          >
            couldn&apos;t save
          </span>
        )}
      </div>

      {editorOpen && editStatus !== 'submitted' && (
        <FeedbackEditor
          value={editText}
          onChange={setEditText}
          onSubmit={() => void handleEditSubmit()}
          onCancel={() => setEditorOpen(false)}
          submitting={editStatus === 'submitting'}
          error={editError}
        />
      )}
    </div>
  );
}

interface FeedbackButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active: boolean;
  pending: boolean;
}

function FeedbackButton({ active, pending, disabled, children, ...rest }: FeedbackButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || pending}
      {...rest}
      style={{
        background: 'none',
        border: 'none',
        padding: '0.15rem 0.3rem',
        cursor: disabled || pending ? 'default' : 'pointer',
        color: active ? 'var(--ml-color-success, #047857)' : 'var(--ml-color-text-muted, #9CA3AF)',
        opacity: pending ? 0.5 : 1,
        borderRadius: '6px',
        display: 'inline-flex',
        alignItems: 'center',
      }}
    >
      {children}
    </button>
  );
}
