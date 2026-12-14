/**
 * Waitlist (`waitlist`, fixed 1x1) and Sign-ups to place (`intake`, 2x1 to 2x2, default
 * 2x1), pages.md. Both declare closed stencils (`figure` and `actions`) backed by
 * `statusFace.ts` over the people roll, and in-place expanded stencils (`action-queue` and
 * `kanban-board`) backed by `statusExpandedHooks.ts`. Neither card has a summary face: at
 * summary visibility, counts come from the name-stripped roll alone.
 */
import { Hourglass, UserPlus, type LucideIcon } from 'lucide-react';
import { cardSize, defineCard } from '@features/widgets';
import type {
  ActionsModel,
  CardModule,
  CardPopupSpec,
  CardSpec,
  CardState,
  CardStencil,
  ExpandedCardStencil,
  FigureModel,
  StencilView,
} from '@features/widgets';
import { useProgramsPageData } from '../../data/programsPageContext';
import { faceState } from '../CardFace';
import type { FaceSize } from '../faceModel';
import { usePeopleRoll } from './peopleRead';
import { useIntakeExpanded, useWaitlistExpanded } from './statusExpandedHooks';
import {
  intakeActionsModel,
  intakeFace,
  waitlistFace,
  waitlistFigureModel,
  type StatusFace,
  type StatusFaceInput,
} from './statusFace';

interface StatusCardSpec {
  card: Omit<CardSpec, 'page' | 'group' | 'hasSummaryFace'>;
  icon: LucideIcon;
  popup: CardPopupSpec;
  face: (input: StatusFaceInput, size: FaceSize) => StatusFace;
  stencil: CardStencil;
  expanded: ExpandedCardStencil;
}

function useStatusInput(): { input: StatusFaceInput; retry: () => void } {
  const data = useProgramsPageData();
  const people = usePeopleRoll(data.nonprofitId);
  const retry = () => {
    if (data.reads.programs.state === 'failed') data.retry();
    if (people.state === 'failed') people.retry();
  };
  return { input: { programs: data.programs, reads: data.reads, people }, retry };
}

function useWaitlistFigure(view: StencilView): FigureModel {
  return waitlistFigureModel(useStatusInput().input, view);
}

function useIntakeActions(view: StencilView): ActionsModel {
  return intakeActionsModel(useStatusInput().input, view);
}

function statusCard(spec: StatusCardSpec): CardModule {
  const card = defineCard({
    ...spec.card,
    page: 'programs',
    group: 'programs',
    hasSummaryFace: false,
  });
  return {
    card,
    icon: spec.icon,
    popup: spec.popup,
    useCardState(): CardState {
      const { input, retry } = useStatusInput();
      return faceState(spec.face(input, '1x1'), retry);
    },
    stencil: spec.stencil,
    expanded: spec.expanded,
  };
}

const SOURCE = 'From the program enrollments of the people you can see, counted on this page.';

export const waitlistCard: CardModule = statusCard({
  card: { key: 'waitlist', title: 'Waitlist', size: 'fixed' },
  icon: Hourglass,
  popup: {
    size: 'wide',
    sentence: "Each program's roster, where the people waiting for a place are marked waitlisted.",
    source: SOURCE,
  },
  face: waitlistFace,
  stencil: { kind: 'figure', useModel: useWaitlistFigure },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: useWaitlistExpanded },
});

export const intakeCard: CardModule = statusCard({
  card: {
    key: 'intake',
    title: 'Sign-ups to place',
    size: {
      min: cardSize(2, 1),
      max: cardSize(2, 2),
      presets: [cardSize(2, 1), cardSize(2, 2)],
      defaultSize: cardSize(2, 1),
    },
  },
  icon: UserPlus,
  popup: {
    size: 'wide',
    sentence:
      "Each program's roster, where people referred and not placed yet are marked referred, and the import for a list of sign-ups.",
    source: SOURCE,
  },
  face: intakeFace,
  stencil: { kind: 'actions', useModel: useIntakeActions },
  expanded: { kind: 'kanban-board', shape: 'wide', useModel: useIntakeExpanded },
});
