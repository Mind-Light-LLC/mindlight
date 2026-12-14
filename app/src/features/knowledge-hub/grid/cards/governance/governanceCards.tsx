/**
 * Governance Memory cards: Phil wants to save (`confirm`) and House rules (`rules`).
 */
import { PenLine, Sparkles } from 'lucide-react';
import { cardSize, defineCard, type CardModule, type StencilView } from '@features/widgets';
import { useMemoryPageData } from '../../memoryPageData';
import { readState } from '../core/coreCards';
import { useConfirmExpandedModel, useHouseRulesExpandedModel } from './governanceExpandedModels';
import { confirmActionsModel, houseRulesFigureModel } from './governanceFaces';
import {
  CONFIRM_WHEN,
  HOUSE_RULES_EMPTY_MESSAGE,
  HOUSE_RULES_WHEN,
  candidateCardState,
  houseRulesFace,
  useCandidateMemories,
  useHouseRulesData,
} from './governanceModel';

const wide = cardSize(2, 1);

export const PHIL_WANTS_TO_SAVE_CARD: CardModule = {
  card: defineCard({
    key: 'confirm',
    title: 'Phil wants to save',
    page: 'home',
    group: 'programs',
    size: { min: wide, max: wide },
  }),
  icon: Sparkles,
  popup: {
    size: 'lg',
    sentence: 'What Phil hears in Chats waits here for you to Save or Skip.',
    source: CONFIRM_WHEN,
  },
  useCardState: () => {
    const { read } = useCandidateMemories();
    return candidateCardState(read);
  },
  stencil: {
    kind: 'actions',
    useModel: (view: StencilView) => {
      const { read } = useCandidateMemories();
      return confirmActionsModel(read.value, view);
    },
  },
  expanded: {
    kind: 'action-queue',
    shape: 'ledger',
    useModel: useConfirmExpandedModel,
  },
};

export const HOUSE_RULES_CARD: CardModule = {
  card: defineCard({
    key: 'rules',
    title: 'House rules',
    page: 'home',
    group: 'programs',
    size: { min: wide, max: wide },
  }),
  icon: PenLine,
  popup: {
    size: 'lg',
    sentence: 'The words your organization uses and avoids, and what Phil must never save.',
    source: `${HOUSE_RULES_WHEN}.`,
  },
  useCardState: () => {
    const data = useMemoryPageData();
    const { read, workingRules, routingRules } = useHouseRulesData();
    return readState(read, houseRulesFace(workingRules, routingRules), {
      title: 'No house rules yet',
      message: HOUSE_RULES_EMPTY_MESSAGE,
      label: 'Open Team',
      onClick: () => data.edit('team'),
    });
  },
  stencil: {
    kind: 'figure',
    useModel: (view: StencilView) => {
      const { workingRules, routingRules } = useHouseRulesData();
      return houseRulesFigureModel(workingRules, routingRules, view);
    },
  },
  expanded: {
    kind: 'creator-studio',
    shape: 'wide',
    useModel: useHouseRulesExpandedModel,
  },
};
