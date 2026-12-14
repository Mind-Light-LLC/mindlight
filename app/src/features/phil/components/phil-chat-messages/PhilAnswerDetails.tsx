import React from 'react';
import type { PhilBlock } from '@/types/philEnvelope';
import { PhilMessageFeedback } from '../../feedback/PhilMessageFeedback';
import { PhilAssistantDetailsDisclosure } from '../PhilAssistantDetailsDisclosure';
import { PhilBlockRenderer, type PhilBlockRendererProps } from '../blocks/PhilBlockRenderer';
import type { PhilMessage as PhilMessageType } from '../../types';
import { PhilEvidenceVerdictNote } from './PhilEvidenceVerdictNote';
import { PhilLiveToolSteps } from './PhilLiveToolSteps';
import { PhilThinkingLogDisclosure } from './PhilThinkingLogDisclosure';
import type { PhilRenderableMessage } from './philAssistantMessageRenderTypes';
import styles from './philAnswerAnatomy.module.css';

/**
 * The open panel of the answer anatomy's one Details fold. Everything that used
 * to stack under an answer as its own add-on lives here: the steps Phil took
 * (live rows while streaming, the finished rows with their trail and receipt
 * after), the evidence verdict, any figure or table after the first, the tool
 * trace and reasoning, the developer plan hint, and the rating row. Each piece
 * keeps its own component and still renders nothing when it has nothing, so the
 * fold only changes where things sit, never whether they can be reached.
 *
 * Loaded lazily by the message body (`React.lazy`) when a person opens Details,
 * so none of this code rides in the chat's first chunk. Whether the fold is
 * offered at all is `philAnswerHasDetails` in `philAnswerAnatomy.ts`.
 */
export interface PhilAnswerDetailsProps {
  msg: PhilRenderableMessage;
  isStreaming: boolean;
  /** "4 sources · Nothing changed in your records", from envelope facts. */
  stepsFooter: string | null;
  /** Figures and tables after the first (see `splitAnswerBlocks`). */
  foldedBlocks: PhilBlock[];
  /** The same block context the inline renderer gets. */
  blockContext: Omit<PhilBlockRendererProps, 'blocks'>;
  /** DEV only: plan steps exist but the execute flag is off. */
  showLamFlagHint: boolean;
  nonprofitId?: string | null;
  conversationId?: string | null;
}

export default function PhilAnswerDetailsPanel({
  msg,
  isStreaming,
  stepsFooter,
  foldedBlocks,
  blockContext,
  showLamFlagHint,
  nonprofitId,
  conversationId,
}: PhilAnswerDetailsProps) {
  return (
    <>
      {isStreaming ? (
        <PhilLiveToolSteps steps={msg.liveToolSteps ?? []} />
      ) : (
        <PhilThinkingLogDisclosure
          thinkingLog={msg.thinkingLog}
          activityTrail={msg.activityTrail}
          turnReceipt={msg.turnReceipt}
          footer={stepsFooter}
          unfolded
        />
      )}
      {isStreaming ? null : (
        <PhilEvidenceVerdictNote verdict={(msg as PhilMessageType).evidenceVerdict} />
      )}
      {foldedBlocks.length > 0 ? (
        <PhilBlockRenderer
          {...blockContext}
          blocks={foldedBlocks}
          data-testid="phil-answer-folded-blocks"
        />
      ) : null}
      <PhilAssistantDetailsDisclosure msg={msg} />
      {showLamFlagHint ? (
        <p className={styles.devHint}>
          Plan steps are present. Set <code>VITE_PHIL_LAM_EXECUTE=1</code> locally to enable Apply
          plan.
        </p>
      ) : null}
      {nonprofitId && msg.content ? (
        <PhilMessageFeedback
          nonprofitId={nonprofitId}
          assistantRunId={msg.assistantRunId || null}
          conversationId={conversationId || null}
          messageId={msg.messageId || msg.id || null}
        />
      ) : null}
    </>
  );
}
