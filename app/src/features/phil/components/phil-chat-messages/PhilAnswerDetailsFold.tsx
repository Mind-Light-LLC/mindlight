import React, { Suspense, lazy, useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { PhilBlock } from '@/types/philEnvelope';
import type { PhilAnswerDetailsProps } from './PhilAnswerDetails';
import anatomy from './philAnswerAnatomy.module.css';
import type { PhilRenderableMessage } from './philAssistantMessageRenderTypes';

// eslint-disable-next-line no-restricted-syntax -- lazy on purpose so the Details code stays out of the chat bundle
const PhilAnswerDetailsPanel = lazy(() => import('./PhilAnswerDetails'));

/** The answer anatomy's one Details fold: closed by default, one toggle. */
export function PhilAnswerDetailsFold(props: PhilAnswerDetailsProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div className={anatomy.details} data-testid="phil-answer-details">
      <button
        type="button"
        className={anatomy.detailsToggle}
        aria-expanded={open}
        aria-controls={panelId}
        data-testid="phil-answer-details-toggle"
        onClick={() => setOpen((current) => !current)}
      >
        Details
        <ChevronDown size={13} strokeWidth={2.4} className={anatomy.detailsChevron} aria-hidden />
      </button>
      {open ? (
        <div id={panelId} className={anatomy.detailsPanel} data-testid="phil-answer-details-panel">
          <Suspense fallback={null}>
            <PhilAnswerDetailsPanel {...props} />
          </Suspense>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Returns non-duplicate Beat-1 `ackText` when present and not already repeated
 * at the start of `msg.content`, the first inline prose block, or the first beat.
 */
export function resolveVisibleAckText(
  msg: PhilRenderableMessage,
  inlineBlocks: readonly PhilBlock[],
): string | null {
  const ackText = typeof msg.ackText === 'string' ? msg.ackText.trim() : '';
  if (!ackText) return null;
  const bodyText = typeof msg.content === 'string' ? msg.content.trim() : '';
  const firstProseBlock =
    inlineBlocks[0]?.kind === 'prose' && 'markdown' in inlineBlocks[0]
      ? inlineBlocks[0].markdown.trim()
      : '';
  const firstBeatText =
    Array.isArray(msg.beats) && typeof msg.beats[0]?.text === 'string'
      ? msg.beats[0].text.trim()
      : '';
  const duplicated =
    bodyText === ackText ||
    (bodyText.length > 0 && bodyText.startsWith(ackText)) ||
    firstProseBlock === ackText ||
    (firstProseBlock.length > 0 && firstProseBlock.startsWith(ackText)) ||
    firstBeatText === ackText ||
    (firstBeatText.length > 0 && firstBeatText.startsWith(ackText));
  return duplicated ? null : ackText;
}
