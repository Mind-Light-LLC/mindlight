/**
 * Core Memory cards: Who we are, Yearly numbers, Programs, and Board and team,
 * plus shared helpers for read states and placeholders.
 */
import { Building2, ChartColumn, Layers, Users, type LucideIcon } from 'lucide-react';
import {
  cardSize,
  defineCard,
  emptyCardState,
  settingsDoor,
  type CardModule,
  type CardState,
  type StencilView,
} from '@features/widgets';
import { useMemoryPageData, type MemoryRead } from '../../memoryPageData';
import {
  programsFace,
  programsFigureModel,
  teamFace,
  teamFigureModel,
  whoChecklistModel,
  whoFace,
  yearlyFace,
  yearlyFigureModel,
} from '../../memoryFaces';
import { useWhoExpandedModel, useYearlyExpandedModel } from './coreExpandedModels';
import { useProgramsExpandedModel, useTeamExpandedModel } from './coreRosterExpandedModels';

export const PROFILE_EDIT_TAB = 'settings:org-profile';
export const NOT_SET_UP = 'Not set up yet';

const one = cardSize(1, 1);
const wide = cardSize(2, 1);

export interface PlaceholderSpec {
  key: string;
  title: string;
  icon: LucideIcon;
  wide?: boolean;
  keeps: string;
}

const homeCard = (
  key: string,
  title: string,
  span: ReturnType<typeof cardSize>,
  group: 'programs' | 'money-totals' = 'programs',
  hasSummaryFace?: boolean,
) =>
  defineCard({ key, title, page: 'home', group, hasSummaryFace, size: { min: span, max: span } });

export function placeholderCard(spec: PlaceholderSpec): CardModule {
  const state: CardState = emptyCardState({
    title: NOT_SET_UP,
    message: spec.keeps,
    action: settingsDoor('org-profile', 'Open the record'),
  });
  return {
    card: homeCard(spec.key, spec.title, spec.wide ? wide : one),
    icon: spec.icon,
    popup: { size: 'lg', sentence: NOT_SET_UP },
    useCardState: () => state,
    stencil: {
      kind: 'figure',
      useModel: () => ({
        value: { display: '0', zero: true },
        line: spec.keeps,
      }),
    },
    expanded: {
      kind: 'dossier-split',
      shape: 'compact',
      useModel: () => ({
        listTitle: spec.title,
        items: [],
        selectedId: null,
        detail: null,
        zeroLine: spec.keeps,
      }),
    },
  };
}

export function readState<T>(
  read: MemoryRead<T>,
  face: unknown,
  empty: { title: string; message: string; label: string; onClick: () => void },
): CardState {
  if (read.state === 'loading') return { status: 'loading' };
  if (read.state === 'failed') return { status: 'error', retry: read.retry };
  return face === null
    ? emptyCardState({
        title: empty.title,
        message: empty.message,
        action: { label: empty.label, onClick: empty.onClick },
      })
    : { status: 'ready' };
}

export const WHO_WE_ARE_CARD: CardModule = {
  card: homeCard('who', 'Who we are', wide),
  icon: Building2,
  popup: {
    size: 'lg',
    sentence: 'Your mission and the facts every application asks for.',
    source: 'From your organization profile.',
  },
  useCardState: () => {
    const d = useMemoryPageData();
    return readState(d.org, whoFace(d.org.value, d.now), {
      title: 'Who you are is not on record',
      message: 'Your mission, EIN and address are not on record yet.',
      label: 'Add them',
      onClick: () => d.edit(PROFILE_EDIT_TAB),
    });
  },
  stencil: {
    kind: 'checklist',
    useModel: (view: StencilView) => {
      const d = useMemoryPageData();
      return whoChecklistModel(d.org.value, d.now, view);
    },
  },
  expanded: {
    kind: 'dossier-split',
    shape: 'wide',
    useModel: useWhoExpandedModel,
  },
};

export const YEARLY_NUMBERS_CARD: CardModule = {
  card: homeCard('yearly', 'Yearly numbers', wide, 'money-totals', true),
  icon: ChartColumn,
  popup: {
    size: 'lg',
    sentence: 'The totals funders ask for, with the year they belong to.',
    source: 'From your organization profile.',
  },
  useCardState: () => {
    const d = useMemoryPageData();
    return readState(d.org, yearlyFace(d.org.value, d.now), {
      title: 'Yearly numbers are missing',
      message: 'Revenue, expenses and people served are not on record yet.',
      label: 'Add them',
      onClick: () => d.edit(PROFILE_EDIT_TAB),
    });
  },
  stencil: {
    kind: 'figure',
    useModel: () => {
      const d = useMemoryPageData();
      return yearlyFigureModel(d.org.value, d.now);
    },
  },
  expanded: {
    kind: 'graph-explorer',
    shape: 'wide',
    useModel: useYearlyExpandedModel,
  },
};

export const PROGRAMS_CARD: CardModule = {
  card: homeCard('programs', 'Programs', one),
  icon: Layers,
  popup: {
    size: 'lg',
    sentence: 'Every program you run, and the ones that ended, kept as they were.',
    source: 'From the Programs page.',
  },
  useCardState: () => {
    const d = useMemoryPageData();
    return readState(d.programs, programsFace(d.programs.value), {
      title: 'No programs yet',
      message: 'Programs you run, and the ones that ended, show up here.',
      label: 'Add a program',
      onClick: () => d.edit('programs'),
    });
  },
  stencil: {
    kind: 'figure',
    useModel: (view: StencilView) => programsFigureModel(useMemoryPageData().programs.value, view),
  },
  expanded: {
    kind: 'media-gallery',
    shape: 'wide',
    useModel: useProgramsExpandedModel,
  },
};

export const BOARD_AND_TEAM_CARD: CardModule = {
  card: homeCard('team', 'Board and team', one),
  icon: Users,
  popup: {
    size: 'lg',
    sentence: 'Who governs, who works here, and who volunteers.',
    source: 'From the Team page.',
  },
  useCardState: () => {
    const d = useMemoryPageData();
    return readState(d.team, teamFace(d.team.value), {
      title: 'No one on the roster',
      message: 'Who governs, who works here, and who volunteers show up here.',
      label: 'Add people',
      onClick: () => d.edit('team'),
    });
  },
  stencil: {
    kind: 'figure',
    useModel: () => teamFigureModel(useMemoryPageData().team.value),
  },
  expanded: {
    kind: 'dossier-split',
    shape: 'wide',
    useModel: useTeamExpandedModel,
  },
};
