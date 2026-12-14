import React from 'react';
import { useOrgFeatureFlag } from '@features/feature-flags';
import { WorkflowRequestCta } from '../WorkflowRequestCta';
import { PhilMessageStructuredActions } from '../PhilMessageStructuredActions';
import { PhilProgramDraftActionHost } from '../PhilProgramDraftActionHost';
import { letterModelFromMessage } from '../letters/letterModel';
import { PhilBlockRenderer } from '../blocks/PhilBlockRenderer';
import type { PhilRenderableBlock } from '../blocks/blockRegistry';
import {
  isStagedWidgetCard,
  widgetPreviewBlockFor,
} from '../blocks/widgetPreview/widgetPreviewModel';
import type { PhilMessage as PhilMessageType } from '../../types';
import type { TaskActionV1 } from '../../lam';
import type { PhilRenderableMessage } from './philAssistantMessageRenderTypes';
import type { PhilBlockAffordances } from './usePhilBlockAffordances';
import styles from './philAnswerAnatomy.module.css';

/**
 * Slot 5 of the answer anatomy: the action card. Every channel that can ask a
 * person for a yes renders here, under the source line and above the follow-up
 * chips: the structured-actions host (staged commits, intake forms, the work
 * builder, LAM plans), the program-draft approval, then one pass through the
 * core block registry for the letter Phil drafted, legacy v3 cards and the
 * created-record receipt, the staged-card preview (thread 7, dark behind
 * `phil.widget_create`), and last the "request this workflow" ask. Each still
 * renders nothing on a row that does not carry it. Money and outbound actions
 * stay behind the governed Approve inside each card; this slot runs nothing
 * itself.
 */
type StructuredActionsProps = React.ComponentProps<typeof PhilMessageStructuredActions>;

export interface PhilAnswerActionsProps {
  msg: PhilRenderableMessage;
  nonprofitId?: string | null;
  conversationId?: string | null;
  userId?: string | null;
  userEmail?: string | null;
  userName?: string | null;
  allowDomainIntakeSubmit: boolean;
  lamExecutionEnabled: boolean;
  lamApplyingRunId: StructuredActionsProps['lamApplyingRunId'];
  onApplyLamPlan: StructuredActionsProps['onApplyLamPlan'];
  onApplyCardActions?: (actions: TaskActionV1[], msg: PhilMessageType) => void | Promise<void>;
  affordances: PhilBlockAffordances;
  /** Mount the structured-actions host (a LAM row, a staged commit, a form or a builder). */
  mountStructuredActions: boolean;
  /** The program-draft approval may be offered (turn settled, submit allowed, not a LAM row). */
  programDraftEnabled: boolean;
  /** Typed blocks carry cards themselves, so the legacy `cards` list is suppressed. */
  hasDisplayBlocks: boolean;
  precedingUserText?: string | null;
}

const asString = (value: string | null | undefined): string | null =>
  typeof value === 'string' ? value : null;

export function PhilAnswerActions({
  msg,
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
  affordances,
  mountStructuredActions,
  programDraftEnabled,
  hasDisplayBlocks,
  precedingUserText = null,
}: PhilAnswerActionsProps) {
  const applyCardActions = onApplyCardActions
    ? (actions: TaskActionV1[]) => onApplyCardActions(actions, msg)
    : undefined;
  const widgetCreateOn = useOrgFeatureFlag('phil.widget_create', nonprofitId ?? null);
  // A staged `stage_widget_create` drawn as the card it will be. With the flag
  // off this is null and the answer renders exactly as before.
  const taskActions = msg.taskActions;
  const threadId = asString(conversationId);
  const widgetPreview = React.useMemo(
    () =>
      widgetCreateOn && typeof nonprofitId === 'string'
        ? widgetPreviewBlockFor(taskActions, nonprofitId, threadId)
        : null,
    [widgetCreateOn, nonprofitId, taskActions, threadId],
  );
  const answerCards = !hasDisplayBlocks && Array.isArray(msg.cards) ? msg.cards : [];
  // The preview replaces the generic staged card for the same draft.
  const legacyCards = widgetPreview
    ? answerCards.filter((card) => !isStagedWidgetCard(card))
    : answerCards;
  // The letter, legacy cards, the created-record receipt and the staged-card
  // preview, as client blocks in the one registry (in the order the answer used
  // to stack them).
  const actionBlocks: PhilRenderableBlock[] = [
    ...(letterModelFromMessage(msg)
      ? [
          {
            kind: 'letter' as const,
            message: msg,
            nonprofitId: typeof nonprofitId === 'string' ? nonprofitId : undefined,
            conversationId: asString(conversationId),
            userId: asString(userId),
          },
        ]
      : []),
    ...legacyCards.map((card) => ({ kind: 'card' as const, card })),
    ...(msg.entityCard ? [{ kind: 'entity_created' as const, data: msg.entityCard }] : []),
    ...(widgetPreview ? [widgetPreview] : []),
  ];

  return (
    <div className={styles.actions} data-testid="phil-answer-actions">
      {mountStructuredActions ? (
        <PhilMessageStructuredActions
          msg={msg}
          nonprofitId={nonprofitId}
          conversationId={conversationId}
          userId={userId}
          userEmail={userEmail}
          userName={userName}
          allowSubmit={allowDomainIntakeSubmit}
          lamExecutionEnabled={lamExecutionEnabled}
          lamApplyingRunId={lamApplyingRunId}
          onApplyLamPlan={onApplyLamPlan}
        />
      ) : null}
      <PhilProgramDraftActionHost
        msg={msg}
        nonprofitId={nonprofitId}
        conversationId={asString(conversationId)}
        userId={asString(userId)}
        userEmail={asString(userEmail)}
        userName={asString(userName)}
        enabled={programDraftEnabled}
        precedingUserText={precedingUserText}
      />
      {actionBlocks.length > 0 ? (
        <PhilBlockRenderer
          blocks={actionBlocks}
          allowApply={allowDomainIntakeSubmit}
          onApplyActions={applyCardActions}
          onNavigate={affordances.onNavigate}
          onSaveGrantOpportunity={affordances.onSaveGrantOpportunity}
          data-testid="phil-answer-action-blocks"
        />
      ) : null}
      {msg.unknownWorkflow && nonprofitId && msg.workflowRequestDraft?.promptHash ? (
        <WorkflowRequestCta
          nonprofitId={nonprofitId}
          conversationId={conversationId}
          promptHash={msg.workflowRequestDraft.promptHash}
          promptExcerpt={
            msg.workflowRequestDraft.promptExcerpt || msg.workflowRequestUserPrompt || ''
          }
        />
      ) : null}
    </div>
  );
}
