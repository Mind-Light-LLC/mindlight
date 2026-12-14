import React from 'react';
import type { PhilCard, PhilCardBlock as PhilCardBlockData } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../../lam';
import { PhilCardRenderer } from '../PhilCardRenderer';

/**
 * Card block: a THIN adapter that renders a `card` block by delegating to the
 * EXISTING `PhilCardRenderer` (no duplicate card logic, no card fork). The
 * governed apply affordance for the card's `actions` is threaded straight through
 * via `onApplyActions` / `allowApply`, exactly as the standalone card render path
 * does, so execution stays governance-gated and no new TaskAction shape is created.
 */
export interface PhilCardBlockProps {
  block: PhilCardBlockData;
  /** Governed apply handler for the card's `actions`. Threaded to the existing renderer. */
  onApplyActions?: (actions: TaskActionV1[], card: PhilCard) => void | Promise<void>;
  /** When false, the apply affordance renders disabled (read-only shared threads). */
  allowApply?: boolean;
  /** Governed navigation for the card's `navigate` steps. Threaded straight through. */
  onNavigate?: (action: TaskActionV1, card: PhilCard) => void | Promise<void>;
  /** Starts the chat-native save flow for a live grant result. */
  onSaveGrantOpportunity?: (card: PhilCard) => void;
  'data-testid'?: string;
}

export function PhilCardBlock({
  block,
  onApplyActions,
  allowApply,
  onNavigate,
  onSaveGrantOpportunity,
  'data-testid': testId,
}: PhilCardBlockProps) {
  return (
    <PhilCardRenderer
      card={block.card}
      onApplyActions={onApplyActions}
      allowApply={allowApply}
      onNavigate={onNavigate}
      onSaveGrantOpportunity={onSaveGrantOpportunity}
      data-testid={testId}
    />
  );
}
