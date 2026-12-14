import React from 'react';
import * as Tooltip from '@radix-ui/react-tooltip';
import { zIndex } from '@styles/tokens';
import styles from './glass.module.css';

/**
 * UtilityTooltip: the workspace's only persistent-guidance slot besides
 * EmptyState (quiet-surface rule: surfaces show data; guidance lives here).
 *
 * - Opens on hover after a 300-500ms band delay (default 400ms) and on
 *   keyboard focus-visible; Escape dismisses (Radix defaults).
 * - Content renders on the overlay-tier glass plate (4.5:1 text contrast,
 *   opaque fallback when backdrop-filter is unsupported, reduced-motion
 *   collapses the fade; see glass.module.css).
 * - Touch devices do not open tooltips; utility copy must never be the only
 *   path to critical information. Triggers keep visible labels or aria-label.
 * - When `content` is undefined or empty, the trigger renders bare: no
 *   wrapper, no empty bubble, no tooltip semantics.
 *
 * Copy guideline: one sentence, under ~90 characters, descriptive only.
 * No claim copy and no tier or payment language.
 */

export const UTILITY_TOOLTIP_DEFAULT_DELAY_MS = 400;

export interface UtilityTooltipProps {
  /** Tooltip copy. undefined or '' renders children with no tooltip wrapper. */
  content: string | undefined;
  /** Single focusable trigger element (rendered via Radix asChild). */
  children: React.ReactElement;
  side?: 'top' | 'right' | 'bottom' | 'left';
  /** Open delay in ms; default 400 (within the 300-500ms band). */
  delayMs?: number;
}

export function UtilityTooltip({
  content,
  children,
  side = 'top',
  delayMs = UTILITY_TOOLTIP_DEFAULT_DELAY_MS,
}: UtilityTooltipProps): JSX.Element {
  if (!content) {
    return children;
  }
  return (
    <Tooltip.Provider delayDuration={delayMs}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            className={styles.tooltipContent}
            side={side}
            sideOffset={6}
            collisionPadding={8}
            style={{ zIndex: zIndex.overlay }}
          >
            {content}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
