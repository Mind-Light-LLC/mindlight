import React from 'react';
import { File as FileIcon } from 'lucide-react';
import { useOrgFeatureFlag } from '@features/feature-flags';
import { applyQuietChrome, isOperatorChromeEnabled, userRequestedSources } from './philQuietChrome';
import { PhilUiActionBar } from '../PhilUiActionBar';
import { PhilClarifyQuestionChips } from './PhilClarifyQuestionChips';
import { PhilAssistantPresentation } from '../PhilAssistantPresentation';
import { PhilMessageStructuredActions } from '../PhilMessageStructuredActions';
import { PhilBlockRenderer } from '../blocks/PhilBlockRenderer';
import { PhilAssistantMessageHeader } from './PhilAssistantMessageHeader';
import { PhilInlineCitations } from './PhilInlineCitations';
import { PhilReplyFooter } from './PhilReplyFooter';
import turnStyles from './philTurnAffordances.module.css';
import { PhilStreamingText } from './PhilStreamingText';
import { PhilAnswerActions } from './PhilAnswerActions';
import { PhilAnswerDetailsFold, resolveVisibleAckText } from './PhilAnswerDetailsFold';
import { PhilTurnProgress } from '../turnProgress/PhilTurnProgress';
import { PhilInlineBrowserSlot, type PhilInlineBrowserSlotProps } from './PhilInlineBrowserSlot';
import {
  philAnswerOffersDetails,
  splitAnswerBlocks,
  splitAssistantAnswerBeats,
} from './philAnswerAnatomy';
import anatomy from './philAnswerAnatomy.module.css';
import bubbleStyles from './philReplyBubble.module.css';
import {
  PhilBlockSegments,
  PhilReplyBubbles,
  answerBubbles,
  blockSegmentsHaveMultipleSteps,
} from './PhilReplyBubbles';
import { PhilTurnBeats } from './PhilTurnBeats';
import { philStepsFoldFooterFromFacts } from './philStepsFoldSummary';
import { usePhilBlockAffordances } from './usePhilBlockAffordances';
import { rawTaskActionsNeedExecuteFlag } from '../../lam/catalog/autoSafeAllowlist';
import { hasPhilInlineCard, resolvePhilInlineCards } from '../../runtime/resolvePhilInlineCard';
import type { PhilMessage as PhilMessageType } from '../../types';
import type { TaskActionV1 } from '../../lam';
import { philAssistantMessageTextStyle } from '../../constants/philChatAssistantTypography';
import { renderStreamingText, renderText } from './renderText';
import type { PhilThinkingState } from '../../types';
import {
  philBlockCitations,
  philBlockKind,
  type PhilRenderableMessage,
} from './philAssistantMessageRenderTypes';

interface PhilAssistantMessageBodyProps {
  msg: PhilRenderableMessage;
  idx: number;
  streamingIdx: number;
  setStreamingIdx: (updater: (current: number) => number) => void;
  /**
   * Kept for callers. The answer no longer reads it: before any frame the
   * progress view says "Working on it" instead of a client-side guess.
   */
  thinkingState?: PhilThinkingState;
  lastAssistantMessageIdx: number;
  nonprofitId?: string | null;
  conversationId?: string | null;
  userId?: string | null;
  userEmail?: string | null;
  userName?: string | null;
  allowDomainIntakeSubmit: boolean;
  lamExecutionEnabled: boolean;
  lamApplyingRunId: React.ComponentProps<typeof PhilMessageStructuredActions>['lamApplyingRunId'];
  onApplyLamPlan: React.ComponentProps<typeof PhilMessageStructuredActions>['onApplyLamPlan'];
  /** Governed apply for a v3 card's `actions` (the LAM `runApplyPlan`); absent renders it disabled. */
  onApplyCardActions?: (actions: TaskActionV1[], msg: PhilMessageType) => void | Promise<void>;
  /** Governed "Open X" navigation for a card (`runNavigateOnly`); absent renders it disabled. */
  onNavigateFromCard?: (action: TaskActionV1, msg: PhilMessageType) => void | Promise<void>;
  onExecuteUiAction: React.ComponentProps<typeof PhilUiActionBar>['onExecute'];
  isLamPlanRow: boolean;
  /** Nearest preceding user prompt (program-design detection, e.g. `/program_creation`). */
  precedingUserText?: string | null;
  /** True when the active clarify turn is docked onto the composer: hide its in-thread copy. */
  activeClarifyDocked?: boolean;
  inlineBrowserEnabled?: boolean;
  onBrowserSessionAction?: PhilInlineBrowserSlotProps['onBrowserSessionAction'];
  onTriggerBrowserDeliverable?: PhilInlineBrowserSlotProps['onTriggerBrowserDeliverable'];
}

/**
 * Renders one Phil answer following the 10/19 answer anatomy: rolling step progress,
 * body-weight prose, at most one inline figure/table, citation/reply footer, action cards,
 * follow-up chips, and a closed Details fold for traces and secondary figures.
 * See `philAnswerAnatomy.ts`.
 */
export const PhilAssistantMessageBody = ({
  msg: rawMsg,
  idx,
  streamingIdx,
  setStreamingIdx,
  lastAssistantMessageIdx,
  nonprofitId,
  conversationId,
  userId,
  userEmail,
  userName,
  allowDomainIntakeSubmit,
  lamExecutionEnabled,
  lamApplyingRunId,
  onApplyLamPlan,
  onApplyCardActions,
  onNavigateFromCard,
  onExecuteUiAction,
  isLamPlanRow,
  precedingUserText = null,
  activeClarifyDocked = false,
  inlineBrowserEnabled,
  onBrowserSessionAction,
  onTriggerBrowserDeliverable,
}: PhilAssistantMessageBodyProps) => {
  const msg = React.useMemo(() => applyQuietChrome(rawMsg), [rawMsg]);
  const streamJobId = msg.streamingJobId;
  const isStreaming = typeof streamJobId === 'string' && Boolean(streamJobId);
  const displayBlocks = Array.isArray(msg.blocks)
    ? msg.blocks.filter((block) => philBlockKind(block) !== 'entity_chip')
    : [];
  const hasDisplayBlocks = displayBlocks.length > 0;
  const hasBlockCitations = displayBlocks.some((block) => philBlockCitations(block).length > 0);
  const { inline: inlineBlocks, folded: foldedBlocks } = splitAnswerBlocks(displayBlocks);

  // A staged commit, vault login, board package, program checklist, intake form,
  // or work builder mounts the structured-actions host even with zero taskActions:
  // staging rides draftAction BY DESIGN, and gating on the LAM row alone hid every
  // staged approval card (2026-08-24).
  const inlineCards = resolvePhilInlineCards(msg);
  const hasStructuredContent = hasPhilInlineCard(msg);
  const hasStagedCommit = inlineCards.some(
    (c) =>
      c.kind === 'staged_commit' ||
      (c.kind === 'program_checklist' && c.items.some((i) => i.source === 'draft_action')),
  );
  const hasIntakeOrBuilder = inlineCards.some(
    (c) => c.kind === 'intake_form' || c.kind === 'work_builder',
  );

  // The folded steps' footer, stated only from what this envelope carried.
  const stepsFooter = philStepsFoldFooterFromFacts({
    citationKeys: hasBlockCitations
      ? displayBlocks.flatMap((block) => philBlockCitations(block).map((c) => JSON.stringify(c)))
      : (msg.sourceCitations ?? []).map((citation) => citation.citationId),
    hasStagedCommit,
    hasOtherWriteChannel:
      hasIntakeOrBuilder ||
      (Array.isArray(msg.taskActions) && msg.taskActions.length > 0) ||
      msg.lamExecution != null,
    ranActionStep: (msg.thinkingLog ?? []).some((step) => step.toolClass !== 'read'),
  });

  // What this turn's blocks are allowed to DO, bound once (`usePhilBlockAffordances`).
  const affordances = usePhilBlockAffordances({
    msg,
    nonprofitId,
    onExecuteUiAction,
    onNavigateFromCard,
  });
  const typing = idx === streamingIdx && Boolean(msg.shouldType);
  const clearTypingIdx = React.useCallback(() => {
    setStreamingIdx((current) => (current === idx ? -1 : current));
  }, [idx, setStreamingIdx]);
  React.useEffect(() => {
    if (typing) clearTypingIdx();
  }, [typing, clearTypingIdx]);
  const replyFooterOn = useOrgFeatureFlag('phil.reply_footer', nonprofitId);
  const showCitations = userRequestedSources(precedingUserText) && !replyFooterOn;
  const blockContext = {
    allowApply: allowDomainIntakeSubmit,
    onApplyActions: onApplyCardActions
      ? (actions: TaskActionV1[]) => onApplyCardActions(actions, msg)
      : undefined,
    streamProse: false,
    onStreamProseComplete: clearTypingIdx,
    showCitations,
    ...affordances,
  };

  // Deliver complete bubbles without character-by-character typewriter replay.
  const textBody = isStreaming ? (
    msg.content ? (
      <PhilStreamingText text={msg.content} isStreaming renderer={renderStreamingText} />
    ) : null
  ) : (
    renderText(msg.content)
  );

  const showClarify =
    Array.isArray(msg.clarifyQuestions) &&
    msg.clarifyQuestions.length > 0 &&
    !isStreaming &&
    !(activeClarifyDocked && idx === lastAssistantMessageIdx);

  const threadUiActions = isStreaming || !isOperatorChromeEnabled() ? undefined : msg.uiActions;

  // DEV hint for plan steps the execute flag still gates. Navigation runs
  // unflagged, so it is excluded: the hint would name a flag that changes nothing.
  const showLamFlagHint =
    msg.role === 'assistant' &&
    !msg.type &&
    Array.isArray(msg.taskActions) &&
    rawTaskActionsNeedExecuteFlag(msg.taskActions) &&
    !lamExecutionEnabled &&
    import.meta.env.DEV;

  const ackText = resolveVisibleAckText(msg, inlineBlocks);
  const turnBeats = Array.isArray(msg.beats) ? msg.beats : [];
  const showTurnBeats =
    (isStreaming && turnBeats.length > 0) || (!isStreaming && turnBeats.length > 1);
  const effectiveInlineBlocks = showTurnBeats
    ? inlineBlocks.filter((block) => philBlockKind(block) !== 'prose')
    : inlineBlocks;
  // Keep any already-shown ackText bubble append-only above live beats, streams, or blocks.
  const showLeadingAckAboveStreamOrBlocks =
    Boolean(ackText) && (isStreaming || hasDisplayBlocks || showTurnBeats);
  // Show only ONE typing indicator at the bottom: PhilTurnBeats renders its own
  // bottom dots while streaming beats, so PhilTurnProgress steps aside whenever
  // live beats are already visible.
  const showBottomTurnProgress = isStreaming && !showTurnBeats;

  const answerBeats =
    !hasDisplayBlocks && !showTurnBeats && !isStreaming && !typing && msg.content
      ? splitAssistantAnswerBeats(msg.content)
      : [];

  // 2. A plain-text answer's prose rides in bubbles; Beat-1 ack joins the stack once done.
  const baseBubbles =
    hasDisplayBlocks || showTurnBeats ? [] : answerBubbles({ textBody, beats: answerBeats });
  const bubbles =
    ackText && !isStreaming && !hasDisplayBlocks && !showTurnBeats
      ? [
          { key: 'ack', content: renderText(ackText), 'data-testid': 'phil-ack-bubble' },
          ...baseBubbles,
        ]
      : baseBubbles;

  const isFreshNewestTurn =
    Boolean(msg.freshTurnArrival) && idx === lastAssistantMessageIdx && !isStreaming;
  const needsFreshBubblePacing =
    isFreshNewestTurn &&
    (showTurnBeats
      ? turnBeats.length > 1
      : effectiveInlineBlocks.length > 0
        ? blockSegmentsHaveMultipleSteps(effectiveInlineBlocks)
        : bubbles.length > 1);
  const [completedTurnRef, setCompletedTurnRef] = React.useState<PhilRenderableMessage | null>(
    null,
  );
  const holdTrailingActions = needsFreshBubblePacing && completedTurnRef !== rawMsg;
  const handleBubblePendingChange = React.useCallback(
    (pending: boolean) => {
      if (!pending) setCompletedTurnRef(rawMsg);
    },
    [rawMsg],
  );

  return (
    <div className={turnStyles.turn} style={{ width: '100%' }}>
      <div className={anatomy.turnGrid}>
        <PhilAssistantMessageHeader />
        <div
          className={`${anatomy.answer} ${bubbleStyles.reply}`}
          style={{ '--phil-reply-gutter': '0px' } as React.CSSProperties}
          data-testid="phil-answer"
        >
          {showLeadingAckAboveStreamOrBlocks && ackText ? (
            <div className={bubbleStyles.group}>
              <div className={bubbleStyles.row}>
                <div
                  className={bubbleStyles.bubble}
                  style={philAssistantMessageTextStyle}
                  data-testid="phil-ack-bubble"
                >
                  {renderText(ackText)}
                </div>
              </div>
            </div>
          ) : null}
          {msg.attachment ? (
            <div className={anatomy.attachment}>
              <FileIcon size={12} /> {msg.attachment.name}
            </div>
          ) : null}
          <PhilAssistantPresentation message={msg} />
          {showTurnBeats ? (
            <PhilTurnBeats
              beats={turnBeats}
              textStyle={philAssistantMessageTextStyle}
              isStreaming={isStreaming}
              animateArrival={idx === lastAssistantMessageIdx}
              onPendingChange={handleBubblePendingChange}
            />
          ) : (
            <PhilReplyBubbles
              bubbles={bubbles}
              textStyle={philAssistantMessageTextStyle}
              animateArrival={isFreshNewestTurn}
              onPendingChange={handleBubblePendingChange}
            />
          )}
          {showBottomTurnProgress ? <PhilTurnProgress isStreaming /> : null}
          <PhilInlineBrowserSlot
            browserSession={msg.browserSession}
            browserDeliverables={msg.browserDeliverables}
            inlineBrowserEnabled={inlineBrowserEnabled}
            showDeliverables={!holdTrailingActions && !isStreaming}
            onBrowserSessionAction={onBrowserSessionAction}
            onTriggerBrowserDeliverable={onTriggerBrowserDeliverable}
          />
          {/* 2 and 3. A typed answer: prose blocks in bubbles, and at most one
            figure or table (with any cards) between them, in turn order. */}
          {effectiveInlineBlocks.length > 0 ? (
            <PhilBlockSegments
              blocks={effectiveInlineBlocks}
              textStyle={philAssistantMessageTextStyle}
              animateArrival={isFreshNewestTurn && !showTurnBeats}
              onPendingChange={showTurnBeats ? undefined : handleBubblePendingChange}
              renderBlocks={(blocks, testId) => (
                <PhilBlockRenderer {...blockContext} blocks={blocks} data-testid={testId} />
              )}
            />
          ) : null}
          {/* 4. Source line. Hidden unless the user explicitly asked for sources. */}
          {holdTrailingActions || !showCitations || hasBlockCitations ? null : (
            <div className={anatomy.source}>
              <PhilInlineCitations citations={msg.sourceCitations} />
            </div>
          )}
          {/* 5. The action card. */}
          {holdTrailingActions ? null : (
            <PhilAnswerActions
              msg={msg}
              nonprofitId={nonprofitId}
              conversationId={conversationId}
              userId={userId}
              userEmail={userEmail}
              userName={userName}
              allowDomainIntakeSubmit={allowDomainIntakeSubmit}
              lamExecutionEnabled={lamExecutionEnabled}
              lamApplyingRunId={lamApplyingRunId}
              onApplyLamPlan={onApplyLamPlan}
              onApplyCardActions={onApplyCardActions}
              affordances={affordances}
              mountStructuredActions={isLamPlanRow || hasStructuredContent}
              programDraftEnabled={
                !isStreaming && !typing && allowDomainIntakeSubmit && !isLamPlanRow
              }
              hasDisplayBlocks={hasDisplayBlocks}
              precedingUserText={precedingUserText}
            />
          )}
          {/* 6. Follow-ups. The active clarify turn is docked onto the composer,
            so in-thread it is a static record, hidden for the docked turn. */}
          {holdTrailingActions ? null : (
            <div className={anatomy.followUps}>
              {showClarify ? (
                <PhilClarifyQuestionChips
                  questions={msg.clarifyQuestions ?? []}
                  interactive={false}
                  onExecuteUiAction={onExecuteUiAction}
                />
              ) : null}
              {threadUiActions && threadUiActions.length > 0 ? (
                <PhilUiActionBar uiActions={threadUiActions} onExecute={onExecuteUiAction} />
              ) : null}
            </div>
          )}
          {/* 7. Reply footer, settled replies only (flag off: never mounts). */}
          {replyFooterOn && !holdTrailingActions && !isStreaming ? (
            <PhilReplyFooter msg={msg} nonprofitId={nonprofitId} />
          ) : null}
          {philAnswerOffersDetails(msg, {
            isStreaming,
            foldedBlockCount: foldedBlocks.length,
            showLamFlagHint,
            canRate: Boolean(nonprofitId && msg.content),
          }) ? (
            <PhilAnswerDetailsFold
              msg={msg}
              isStreaming={isStreaming}
              stepsFooter={stepsFooter}
              foldedBlocks={foldedBlocks}
              blockContext={blockContext}
              showLamFlagHint={showLamFlagHint}
              nonprofitId={nonprofitId}
              conversationId={conversationId}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};
