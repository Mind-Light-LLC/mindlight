import React from 'react';
import { saveDiscoveredGrantOpportunity, type DiscoveredGrantSaveResult } from '@api';
import { useSetupStepAction } from '../../hooks/useSetupStepAction';
import { citationSourceGroup, navTargetForCitation } from './citationNavigation';
import { dispatchDashboardTabNavigation } from '../../runtime/philUiActionBus';
import type {
  PhilCitation,
  PhilCard,
  PhilSetupStepBlock,
  PhilToolInventoryBlock,
} from '@/types/philEnvelope';
import type { PhilUiActionGate } from '../../runtime/philEnvelope';
import type { PhilMessage } from '../../types';
import type { TaskActionV1 } from '../../lam';
import type { PhilBlockContext } from '../blocks/blockRegistry';

/**
 * Everything a turn's blocks are allowed to DO, bound once per message.
 *
 * Split out of `PhilAssistantMessageBody` when the card navigate handler pushed
 * that file past the modularity cap. The seam is a real one rather than a line
 * count: the body decides what a turn LOOKS like, this decides what its
 * affordances DO, and each new block kind that carries an action lands here
 * instead of growing the render tree.
 *
 * Returns exactly the `PhilBlockContext` handler set, so the body threads one
 * object into `PhilBlockRenderer` and cannot forget one.
 *
 * No `any`. No em dashes.
 */

/** Naming the tools you already run is a plain chat send; nothing to gate. */
const TOOL_INVENTORY_GATE: PhilUiActionGate = {
  activityKey: 'phil.clarify_reply',
  availability: 'available',
  reasonCode: 'ok',
  reasonText: '',
  upgradePath: null,
  requestAccessHint: null,
};

type ExecuteUiAction = (action: {
  type: 'seed_followup';
  label: string;
  prompt: string;
  submit: boolean;
  gate: PhilUiActionGate;
}) => void | Promise<void>;

export interface PhilBlockAffordanceParams {
  msg: PhilMessage;
  nonprofitId?: string | null;
  onExecuteUiAction: ExecuteUiAction;
  /** Host handler for a card's `navigate` step. Absent -> the Open control renders disabled. */
  onNavigateFromCard?: (action: TaskActionV1, msg: PhilMessage) => void | Promise<void>;
}

export type PhilBlockAffordances = Required<
  Pick<
    PhilBlockContext,
    'onCitationActivate' | 'onSetupStepAction' | 'onToolInventorySubmit' | 'onSaveGrantOpportunity'
  >
> &
  Pick<PhilBlockContext, 'onNavigate'>;

export function usePhilBlockAffordances({
  msg,
  nonprofitId,
  onExecuteUiAction,
  onNavigateFromCard,
}: PhilBlockAffordanceParams): PhilBlockAffordances {
  // Setup credential card. The hook writes the ladder and launches the authorize
  // hop; it never marks a rung done on click, only in flight.
  const runSetupStepAction = useSetupStepAction({
    nonprofitId: typeof nonprofitId === 'string' ? nonprofitId : null,
  });

  const onSetupStepAction = React.useCallback(
    (action: 'primary' | 'delegate' | 'defer', block: PhilSetupStepBlock) => {
      void runSetupStepAction(action, block);
    },
    [runSetupStepAction],
  );

  /**
   * A tool-inventory submission becomes ONE ordinary follow-up message.
   *
   * Deliberately the same `seed_followup` path a clarify chip uses rather than a
   * direct write. The answer to "what do you use" is org knowledge Phil needs on
   * every later turn, and the transcript is what he reads; a write that skipped
   * it would leave him composing the next rung without the answer he just got.
   *
   * An empty selection is a real answer ("none of these"), so it sends its own
   * sentence instead of falling through to the tick list.
   */
  const onToolInventorySubmit = React.useCallback(
    (keys: string[], block: PhilToolInventoryBlock) => {
      const chosen = block.options.filter((option) => keys.includes(option.key));
      const prompt =
        chosen.length === 0
          ? 'We do not use any of those.'
          : `We use ${chosen.map((option) => option.label).join(', ')}.`;
      void onExecuteUiAction({
        type: 'seed_followup',
        label: 'Tools we use',
        prompt,
        submit: true,
        gate: TOOL_INVENTORY_GATE,
      });
    },
    [onExecuteUiAction],
  );

  // Per-block citation pills navigate to the cited source via the same
  // `navigate_mode` primitive the legacy inline-citation surface uses. Only fires
  // for a citation that resolves to a workspace tab; a RAG chunk / user-said
  // citation has no tab, so `PhilBlockCitations` renders it non-interactive.
  const onCitationActivate = React.useCallback((citation: PhilCitation) => {
    const target = navTargetForCitation(citation);
    if (!target) return;
    dispatchDashboardTabNavigation(target, `Open ${citationSourceGroup(citation)}`);
  }, []);

  /**
   * Save writes the card itself, not a chat message. It used to seed a follow-up
   * carrying only the program and link, so every fact the card read off the
   * funder's page was lost at the moment the director acted on it. The click is
   * the confirmation; the outcome resolves back to the card, which reports it.
   */
  const onSaveGrantOpportunity = React.useCallback(
    (card: PhilCard): Promise<DiscoveredGrantSaveResult> =>
      typeof nonprofitId === 'string' && nonprofitId
        ? saveDiscoveredGrantOpportunity(nonprofitId, card)
        : Promise.resolve({
            status: 'error',
            message: 'Open your workspace before saving a grant.',
          }),
    [nonprofitId],
  );

  // One binding shared by the block path and the legacy `cards` path, so a card
  // behaves identically whichever stream carried it.
  const onNavigate = React.useMemo(
    () =>
      onNavigateFromCard ? (action: TaskActionV1) => onNavigateFromCard(action, msg) : undefined,
    [onNavigateFromCard, msg],
  );

  return {
    onCitationActivate,
    onSetupStepAction,
    onToolInventorySubmit,
    onSaveGrantOpportunity,
    onNavigate,
  };
}
