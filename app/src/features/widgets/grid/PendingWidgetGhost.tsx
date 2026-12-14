/**
 * The dashed "lands here" card (thread 7): a widget Phil staged that is waiting for
 * approval, drawn in the grid at the size and in the place the real card will take. It is
 * not a card yet, so it has no face, no controls and no pop-up, and nothing on it grows or
 * moves on hover, so the cards around it never reflow. See `usePendingWidgetDrafts`.
 */
import type { ReactElement } from 'react';
import type { CardSlot } from './CardFrame';
import type { PendingWidgetDraft } from './usePendingWidgetDrafts';
import styles from './cardGrid.module.css';

export const PENDING_GHOST_LINE = 'Preview · lands here when you add it';

export interface PendingWidgetGhostProps {
  title: string;
  /** The size class the real card will draw at, so the ghost reads at the same density. */
  sizeClass?: CardSlot['sizeClass'];
}

export function PendingWidgetGhost({ title, sizeClass }: PendingWidgetGhostProps) {
  return (
    <div
      className={styles.pendingGhost}
      data-testid="pending-widget-ghost"
      data-size={sizeClass}
      aria-label={`${title}, waiting for approval. ${PENDING_GHOST_LINE}.`}
      role="group"
    >
      <b className={styles.pendingGhostTitle}>{title}</b>
      <span className={styles.pendingGhostLine}>{PENDING_GHOST_LINE}</span>
    </div>
  );
}

/** Draws the ghost for a grid slot when the slot is a pending draft, else null. */
export function renderPendingGhost(
  drafts: readonly PendingWidgetDraft[],
  slot: CardSlot,
): ReactElement | null {
  const draft = drafts.find((entry) => entry.key === slot.card.key);
  return draft ? <PendingWidgetGhost title={draft.title} sizeClass={slot.sizeClass} /> : null;
}
