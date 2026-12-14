/**
 * Grounded Team card modules (`board`, `routing`, `staff`, `leadership`), built on the
 * pure face models in this folder and rendered through shared closed and expanded stencils.
 */
import { createContext, useContext, type ReactNode } from 'react';
import { Landmark, Route, SquareKanban, Users } from 'lucide-react';
import {
  cardSize,
  defineCard,
  emptyCardState,
  type CardModule,
  type FigureModel,
  type PipelineModel,
  type RosterModel,
  type StencilView,
} from '@features/widgets';
import { useTeamPageData } from '../data/TeamPageDataProvider';
import { useBoardExpandedModel } from './boardExpanded';
import { boardFace, boardPipelineModel } from './boardFace';
import { useLeadershipExpandedModel } from './leadershipExpanded';
import { leadershipFace, leadershipRosterModel } from './leadershipFace';
import { useRoutingExpandedModel } from './routingExpanded';
import { routingFace, routingRosterModel } from './routingFace';
import { useStaffExpandedModel } from './staffExpanded';
import { staffFace, staffFigureModel } from './staffFace';
import {
  BOARD_EMPTY,
  LEADERSHIP_EMPTY_CARD,
  LEADERSHIP_HIDDEN,
  ROUTING_EMPTY,
  STAFF_EMPTY,
  faceToCardState,
} from './teamEmptyCopy';
export { faceToCardState };

export const SETTINGS_ORG_PROFILE_TAB = 'settings:org-profile';

export interface TeamPageDoors {
  nonprofit: { id?: string; name?: string | null };
  isOwner: boolean;
  volunteers: unknown[];
  onRefresh: () => void;
  initialVolunteersBody: 'overview' | 'people';
  onNavigateTab: (tabId: string) => void;
  onOpenCard?: (key: string) => void;
}

const TeamPageDoorsContext = createContext<TeamPageDoors | null>(null);

export function TeamPageDoorsProvider(p: { value: TeamPageDoors; children: ReactNode }) {
  return (
    <TeamPageDoorsContext.Provider value={p.value}>{p.children}</TeamPageDoorsContext.Provider>
  );
}

export function useTeamPageDoors(): TeamPageDoors {
  const ctx = useContext(TeamPageDoorsContext);
  const data = useTeamPageData();
  if (ctx) return ctx;
  return {
    nonprofit: { id: data.nonprofitId },
    isOwner: false,
    volunteers: [],
    onRefresh: data.retry,
    initialVolunteersBody: 'overview',
    onNavigateTab: () => undefined,
  };
}

const one = cardSize(1, 1);
const wide = cardSize(2, 1);
const large = cardSize(2, 2);
const maxSpan = cardSize(4, 2);

export const teamCard = (key: string, title: string, span: ReturnType<typeof cardSize>) =>
  defineCard({
    key,
    title,
    page: 'team',
    group: 'programs',
    hasSummaryFace: true,
    size: { min: one, max: maxSpan, presets: [one, wide, large], defaultSize: span },
  });

function useBoardPipeline(view: StencilView): PipelineModel {
  const data = useTeamPageData();
  return boardPipelineModel(boardFace(data, view.sizeClass), view);
}

export const BOARD_CARD: CardModule = {
  card: teamCard('board', 'Board', large),
  icon: SquareKanban,
  popup: {
    size: 'full',
    sentence: 'What Phil proposed, what waits for approval, and what the team is doing.',
    source: 'From teammate tasks, Phil work items, and outbound messages.',
  },
  useCardState: () => {
    const d = useTeamPageData();
    const face = boardFace(d, 'large');
    if (
      face.state === 'ready' &&
      face.note !== null &&
      face.stages.every((stage) => stage.count.value === 0)
    ) {
      return { status: 'error', retry: d.retry };
    }
    return faceToCardState(face, d.retry, BOARD_EMPTY);
  },
  stencil: { kind: 'pipeline', useModel: useBoardPipeline },
  expanded: { kind: 'dossier-split', shape: 'wide', useModel: useBoardExpandedModel },
};

function useRoutingRoster(view: StencilView): RosterModel {
  return routingRosterModel(useTeamPageData(), view);
}

export const ROUTING_CARD: CardModule = {
  card: teamCard('routing', 'Routing', large),
  icon: Route,
  popup: {
    size: 'wide',
    sentence: 'Who owns, approves, and backs up each kind of work.',
    source: 'From seats, assignments, and capability routes.',
  },
  useCardState: () => {
    const d = useTeamPageData();
    return faceToCardState(routingFace(d, 'large'), d.retry, ROUTING_EMPTY);
  },
  stencil: { kind: 'roster', useModel: useRoutingRoster },
  expanded: { kind: 'kanban-board', shape: 'wide', useModel: useRoutingExpandedModel },
};

function useStaffFigure(view: StencilView): FigureModel {
  return staffFigureModel(staffFace(useTeamPageData()), view);
}

export const STAFF_CARD: CardModule = {
  card: teamCard('staff', 'Staff', wide),
  icon: Users,
  popup: {
    size: 'full',
    sentence: 'Everyone on the team, their role, and invitations still waiting.',
    source: 'From the workspace team roster and staff invitations.',
  },
  useCardState: () => {
    const d = useTeamPageData();
    return faceToCardState(staffFace(d), d.retry, STAFF_EMPTY);
  },
  stencil: { kind: 'figure', useModel: useStaffFigure },
  expanded: { kind: 'creator-studio', shape: 'wide', useModel: useStaffExpandedModel },
};

function useLeadershipRoster(view: StencilView): RosterModel {
  return leadershipRosterModel(leadershipFace(useTeamPageData()), view);
}

export const LEADERSHIP_CARD: CardModule = {
  card: teamCard('leadership', 'Leadership', wide),
  icon: Landmark,
  popup: {
    size: 'lg',
    sentence: 'The chief executive and board chair on the organization record.',
    source: 'From the organization record.',
  },
  useCardState: () => {
    const d = useTeamPageData();
    const face = leadershipFace(d);
    return face.state === 'hidden'
      ? emptyCardState(LEADERSHIP_HIDDEN)
      : faceToCardState(face, d.retry, LEADERSHIP_EMPTY_CARD);
  },
  stencil: { kind: 'roster', useModel: useLeadershipRoster },
  expanded: { kind: 'dossier-split', shape: 'wide', useModel: useLeadershipExpandedModel },
};
