/**
 * Contract cards 1 through 4 for `planned_surfaces.verification`:
 * 1. Verification queue (`2x2`, `actions`), 2. Waiting for approval (`figure`),
 * 3. Assurance tiers (`chart: donut`), 4. Program rule packs (`2x1`, `checklist`).
 */
import { ClipboardCheck, Clock, Layers, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import {
  emptyCardState,
  settingsDoor,
  type CardSize,
  type CardState,
  type CardStencil,
  type ExpandedCardStencil,
  type StencilCardModule,
  type StencilView,
} from '@features/widgets';
import { useEligibilityGrid } from './eligibilityGridContext';
import { S1, S2X1, S2X2, WAITING_FOR_APPROVAL_COPY, eligibilityCard } from './eligibilityGridModel';
import {
  useAssuranceTiersExpandedModel,
  useProgramRulePacksExpandedModel,
  useVerificationQueueExpandedModel,
  useWaitingForApprovalExpandedModel,
} from './queueAndAssuranceExpanded';
import {
  assuranceTiersChartModel,
  programRulePacksChecklistModel,
  verificationQueueActionsModel,
  waitingForApprovalFigureModel,
} from './queueAndAssuranceFaces';

export function useOverviewCardState(): CardState {
  const { state, nonprofitId, stale, retry } = useEligibilityGrid();
  if (state === 'loading') return { status: 'loading' };
  if (state === 'error') return { status: 'error', retry };
  if (!nonprofitId) {
    return emptyCardState({
      title: 'No organization open',
      message: 'Verification records show up here once an organization is open.',
      action: settingsDoor('workspace', 'Choose an organization'),
    });
  }
  return stale ? { status: 'ready', stale } : { status: 'ready' };
}

export function buildEligibilityModule(spec: {
  key: string;
  title: string;
  presets: readonly CardSize[];
  defaultSize: CardSize;
  icon: LucideIcon;
  size: 'lg' | 'wide';
  sentence: string;
  source: string;
  stencil: CardStencil;
  expanded: ExpandedCardStencil;
}): StencilCardModule {
  return {
    card: eligibilityCard(spec.key, spec.title, spec.presets, spec.defaultSize),
    icon: spec.icon,
    popup: { size: spec.size, sentence: spec.sentence, source: spec.source },
    useCardState: useOverviewCardState,
    stencil: spec.stencil,
    expanded: spec.expanded,
  };
}

export const VERIFICATION_QUEUE_CARD: StencilCardModule = buildEligibilityModule({
  key: 'verification-queue',
  title: 'Verification queue',
  presets: [S1, S2X1, S2X2],
  defaultSize: S2X2,
  icon: ClipboardCheck,
  size: 'wide',
  sentence: 'Review income-band checks, resend links, or approve results.',
  source: 'From eligibility receipts and document requests.',
  stencil: {
    kind: 'actions',
    useModel: (view: StencilView) =>
      verificationQueueActionsModel(useEligibilityGrid().overview, view),
  },
  expanded: {
    kind: 'action-queue',
    shape: 'ledger',
    useModel: useVerificationQueueExpandedModel,
  },
});

export const WAITING_FOR_APPROVAL_CARD: StencilCardModule = buildEligibilityModule({
  key: 'waiting-for-approval',
  title: 'Waiting for approval',
  presets: [S1, S2X1],
  defaultSize: S1,
  icon: Clock,
  size: 'lg',
  sentence: WAITING_FOR_APPROVAL_COPY,
  source: 'From pending eligibility receipts.',
  stencil: {
    kind: 'figure',
    useModel: (view: StencilView) =>
      waitingForApprovalFigureModel(useEligibilityGrid().overview, view),
  },
  expanded: {
    kind: 'action-queue',
    shape: 'compact',
    useModel: useWaitingForApprovalExpandedModel,
  },
});

export const ASSURANCE_TIERS_CARD: StencilCardModule = buildEligibilityModule({
  key: 'assurance-tiers',
  title: 'Assurance tiers',
  presets: [S1, S2X1],
  defaultSize: S1,
  icon: Layers,
  size: 'lg',
  sentence: 'Verified households by source, documents, and self-attestation.',
  source: 'From approved eligibility receipts.',
  stencil: {
    kind: 'chart',
    useModel: (view: StencilView) => assuranceTiersChartModel(useEligibilityGrid().overview, view),
  },
  expanded: {
    kind: 'graph-explorer',
    shape: 'wide',
    useModel: useAssuranceTiersExpandedModel,
  },
});

export const PROGRAM_RULE_PACKS_CARD: StencilCardModule = buildEligibilityModule({
  key: 'program-rule-packs',
  title: 'Program rule packs',
  presets: [S1, S2X1, S2X2],
  defaultSize: S2X1,
  icon: SlidersHorizontal,
  size: 'wide',
  sentence: 'Income threshold and proof validity per program.',
  source: 'From program income limit rules.',
  stencil: {
    kind: 'checklist',
    useModel: (view: StencilView) =>
      programRulePacksChecklistModel(useEligibilityGrid().overview, view),
  },
  expanded: {
    kind: 'dossier-split',
    shape: 'ledger',
    useModel: useProgramRulePacksExpandedModel,
  },
});
