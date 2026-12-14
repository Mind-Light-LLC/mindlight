/**
 * The five Campaigns workspace cards: Raised toward goal, Gift range, Case builder,
 * Quiet phase, and Timeline. Each declares a closed `stencil` and an in-place `expanded`
 * stencil backed by `useCampaignsPageData()`.
 */
import { BarChart3, CalendarClock, FileEdit, Lock, Rocket } from 'lucide-react';
import type {
  CardModule,
  CardState,
  ChartModel,
  ChecklistModel,
  FigureModel,
  GoalModel,
  StencilView,
} from '@features/widgets';
import { useCampaignsPageData } from '../data/CampaignsPageDataProvider';
import {
  FOUR_BY_ONE,
  ONE_BY_ONE,
  TWO_BY_ONE,
  TWO_BY_TWO,
  campaignsCardSpec,
  campaignsFaceState,
  makeCampaignCardStateHook,
  newCampaignAction,
  useCampaignsCardHost,
} from './campaignsCardHost';
import { useCaseExpandedModel } from './caseExpanded';
import { caseFace, caseFigureModel } from './caseFace';
import { useGiftRangeExpandedModel } from './giftRangeExpanded';
import { giftRangeChartModel, giftRangeFace } from './giftRangeFace';
import { useQuietPhaseExpandedModel } from './quietPhaseExpanded';
import { quietPhaseFace, quietPhaseFigureModel } from './quietPhaseFace';
import { useRaisedExpandedModel } from './raisedExpanded';
import { raisedFace, raisedGoalModel } from './raisedFace';
import { useTimelineExpandedModel } from './timelineExpanded';
import { timelineChecklistModel, timelineFace } from './timelineFace';

function useRaisedGoal(view: StencilView): GoalModel {
  return raisedGoalModel(raisedFace(useCampaignsPageData()), view);
}

export const RAISED_CARD: CardModule = {
  card: campaignsCardSpec('raised', 'Raised toward goal', TWO_BY_TWO, 'money-totals'),
  icon: Rocket,
  popup: {
    size: 'full',
    sentence: 'Every campaign on record, its goal, and what has come in.',
    source: 'From your campaigns, recorded gifts, and open pledges.',
  },
  useCardState: makeCampaignCardStateHook((d) => raisedFace(d)),
  stencil: { kind: 'goal', useModel: useRaisedGoal },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useRaisedExpandedModel },
};

function useGiftRangeState(): CardState {
  const data = useCampaignsPageData();
  const host = useCampaignsCardHost();
  const action = !data.campaign
    ? newCampaignAction(host)
    : host?.onRecordPledge
      ? { label: 'Record a pledge', onClick: host.onRecordPledge }
      : undefined;
  return campaignsFaceState(
    giftRangeFace(data),
    data.retry,
    action,
    data.campaign ? 'No gift table yet' : 'No campaign yet',
  );
}

function useGiftRangeChart(view: StencilView): ChartModel {
  return giftRangeChartModel(giftRangeFace(useCampaignsPageData()), view);
}

export const GIFT_RANGE_CARD: CardModule = {
  card: campaignsCardSpec('gift-range', 'Gift range', TWO_BY_ONE, 'money-totals'),
  icon: BarChart3,
  popup: {
    size: 'lg',
    sentence: 'What the goal needs at each gift level, and the pledges naming this campaign.',
    source: 'From your campaign goal and open pledges.',
  },
  useCardState: useGiftRangeState,
  stencil: { kind: 'chart', useModel: useGiftRangeChart },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useGiftRangeExpandedModel },
};

function useCaseState(): CardState {
  const data = useCampaignsPageData();
  const host = useCampaignsCardHost();
  const action = !data.campaign
    ? newCampaignAction(host)
    : host?.onOpenCard
      ? { label: 'Write case', onClick: () => host.onOpenCard('case') }
      : undefined;
  return campaignsFaceState(
    caseFace(data),
    data.retry,
    action,
    data.campaign ? 'No case document yet' : 'No campaign yet',
  );
}

function useCaseFigure(view: StencilView): FigureModel {
  return caseFigureModel(caseFace(useCampaignsPageData()), view);
}

export const CASE_CARD: CardModule = {
  card: campaignsCardSpec('case', 'Case builder', ONE_BY_ONE, 'programs'),
  icon: FileEdit,
  popup: {
    size: 'wide',
    sentence: 'Draft and edit the case for support for this campaign.',
    source: 'Saved draft from your campaign record.',
  },
  useCardState: useCaseState,
  stencil: { kind: 'figure', useModel: useCaseFigure },
  expanded: { kind: 'creator-studio', shape: 'wide', useModel: useCaseExpandedModel },
};

function useQuietPhaseFigure(view: StencilView): FigureModel {
  return quietPhaseFigureModel(quietPhaseFace(useCampaignsPageData()), view);
}

export const QUIET_PHASE_CARD: CardModule = {
  card: campaignsCardSpec('quiet-phase', 'Quiet phase', ONE_BY_ONE, 'money-totals'),
  icon: Lock,
  popup: {
    size: 'wide',
    sentence: 'Lead gifts and quiet-phase readiness before going public.',
    source: 'From your campaign goal and open pledges.',
  },
  useCardState: makeCampaignCardStateHook((d) => quietPhaseFace(d)),
  stencil: { kind: 'figure', useModel: useQuietPhaseFigure },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: useQuietPhaseExpandedModel },
};

function useTimelineChecklist(view: StencilView): ChecklistModel {
  const data = useCampaignsPageData();
  const host = useCampaignsCardHost();
  return timelineChecklistModel(timelineFace(data, host?.now ?? new Date()), view);
}

export const TIMELINE_CARD: CardModule = {
  card: campaignsCardSpec('timeline', 'Timeline', FOUR_BY_ONE, 'programs'),
  icon: CalendarClock,
  popup: {
    size: 'full',
    sentence: 'Phases, dates, and milestones across the campaign.',
    source: 'Start and end dates from your campaign record.',
  },
  useCardState: makeCampaignCardStateHook((d, h) => timelineFace(d, h?.now ?? new Date())),
  stencil: { kind: 'checklist', useModel: useTimelineChecklist },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useTimelineExpandedModel },
};

export const CAMPAIGNS_CARD_MODULES: readonly CardModule[] = [
  RAISED_CARD,
  GIFT_RANGE_CARD,
  CASE_CARD,
  QUIET_PHASE_CARD,
  TIMELINE_CARD,
];
