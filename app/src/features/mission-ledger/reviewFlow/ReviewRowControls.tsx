import React from 'react';

import { Badge } from '@components/ui';

import type { ReviewDecision } from './reviewFlowTypes';

/**
 * Three-button cluster used at the head of every reviewable row.
 * The visual affordance is intentionally simple in Wave 2: three
 * outlined buttons with the active one filled. Design owns the
 * final treatment (see handoff doc); this implementation matches
 * the existing Button + Badge color tokens so we don't introduce
 * unreviewed colors into the chrome.
 */
export interface ReviewRowControlsProps {
  decision: ReviewDecision;
  onKeep: () => void;
  onEdit: () => void;
  onDiscard: () => void;
  /**
   * Optional id namespace that gets baked into every control's
   * `data-testid` so tests can target a specific row's buttons
   * unambiguously. e.g. `pillar-001` produces
   * `review-control-keep-pillar-001`.
   */
  rowKey: string;
  disabled?: boolean;
}

const buttonBase: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.3rem',
  padding: '0.3rem 0.7rem',
  fontSize: '0.72rem',
  fontWeight: 600,
  letterSpacing: '0.02em',
  borderRadius: '999px',
  cursor: 'pointer',
  background: 'transparent',
  color: 'rgba(225, 220, 205, 0.7)',
  border: '1px solid rgba(225, 220, 205, 0.18)',
  transition: 'background 0.15s ease, color 0.15s ease, border-color 0.15s ease',
};

function activeStyle(variant: 'keep' | 'edit' | 'discard'): React.CSSProperties {
  switch (variant) {
    case 'keep':
      return {
        background: 'rgba(34, 197, 94, 0.14)',
        color: '#86EFAC',
        borderColor: 'rgba(34, 197, 94, 0.4)',
      };
    case 'edit':
      return {
        background: 'rgba(212, 175, 55, 0.16)',
        color: '#F4D050',
        borderColor: 'rgba(212, 175, 55, 0.4)',
      };
    case 'discard':
    default:
      return {
        background: 'rgba(239, 68, 68, 0.14)',
        color: '#FCA5A5',
        borderColor: 'rgba(239, 68, 68, 0.4)',
      };
  }
}

function decisionLabel(decision: ReviewDecision): {
  variant: 'success' | 'warning' | 'danger' | 'neutral';
  label: string;
} {
  switch (decision) {
    case 'kept':
      return { variant: 'success', label: 'Kept' };
    case 'edited':
      return { variant: 'warning', label: 'Edited' };
    case 'discarded':
      return { variant: 'danger', label: 'Discarded' };
    case 'pending':
    default:
      return { variant: 'neutral', label: 'Needs review' };
  }
}

export function ReviewDecisionBadge({ decision }: { decision: ReviewDecision }) {
  const { variant, label } = decisionLabel(decision);
  return (
    <Badge variant={variant} size="xs" dot aria-label={`Decision: ${label}`}>
      {label}
    </Badge>
  );
}

export function ReviewRowControls({
  decision,
  onKeep,
  onEdit,
  onDiscard,
  rowKey,
  disabled = false,
}: ReviewRowControlsProps) {
  const keepStyle = decision === 'kept' ? { ...buttonBase, ...activeStyle('keep') } : buttonBase;
  const editStyle = decision === 'edited' ? { ...buttonBase, ...activeStyle('edit') } : buttonBase;
  const discardStyle =
    decision === 'discarded' ? { ...buttonBase, ...activeStyle('discard') } : buttonBase;

  return (
    <div
      role="group"
      aria-label="Row review controls"
      data-testid={`review-controls-${rowKey}`}
      style={{ display: 'inline-flex', gap: '0.4rem' }}
    >
      <button
        type="button"
        onClick={onKeep}
        disabled={disabled}
        aria-pressed={decision === 'kept'}
        data-testid={`review-control-keep-${rowKey}`}
        style={{ ...keepStyle, opacity: disabled ? 0.55 : 1 }}
      >
        Keep
      </button>
      <button
        type="button"
        onClick={onEdit}
        disabled={disabled}
        aria-pressed={decision === 'edited'}
        data-testid={`review-control-edit-${rowKey}`}
        style={{ ...editStyle, opacity: disabled ? 0.55 : 1 }}
      >
        Edit
      </button>
      <button
        type="button"
        onClick={onDiscard}
        disabled={disabled}
        aria-pressed={decision === 'discarded'}
        data-testid={`review-control-discard-${rowKey}`}
        style={{ ...discardStyle, opacity: disabled ? 0.55 : 1 }}
      >
        Discard
      </button>
    </div>
  );
}
