/**
 * The people cards (pages.md, Donors; maps/donors.md, `donors-cards-people`): Pledges
 * (`commitments`) on the default page, and Directory (`directory`), Segments (`segments`)
 * and New donors (`new-donors`) in the gallery. Each declares a closed stencil (`chart`,
 * `roster`, `figure`, `actions`) and an expanded stencil (`graph-explorer`,
 * `dossier-split`, `creator-studio`, `action-queue`).
 */
import { useCallback, useEffect, useState } from 'react';
import { Activity, CalendarClock, UserPlus, Users } from 'lucide-react';
import { listDonorSegments, type DonorSegment } from '@api';
import { cardSize as s, defineCard, emptyCardState, tabDoor } from '@features/widgets';
import type {
  ActionsModel,
  CardModule,
  CardState,
  ChartModel,
  FigureModel,
  RosterModel,
  StencilView,
} from '@features/widgets';
import { useDonorCardData, type CardRead } from '../../data/DonorCardData';
import { useDonorPeople, useDonorsPage } from '../../data/cardHost';
import {
  useCommitmentsExpanded,
  useDirectoryExpanded,
  useNewDonorsExpanded,
  useSegmentsExpanded,
} from './expanded';
import {
  COMMITMENTS_POPUP,
  DIRECTORY_POPUP,
  NEW_DONORS_POPUP,
  SEGMENTS_POPUP,
  commitmentsFace,
  directoryFace,
  newDonorsFace,
  segmentsFace,
} from './faces';
import type { PeopleFace, SavedSegmentSummary } from './faces';
import {
  commitmentsChartModel,
  directoryRosterModel,
  newDonorsActionsModel,
  segmentsFigureModel,
} from './stencilModels';

const EMPTY_SEGMENTS: CardRead<SavedSegmentSummary> = { items: [], loading: false, error: null };

function toSegmentSummary(row: DonorSegment): SavedSegmentSummary {
  const def = row.definition && typeof row.definition === 'object' ? row.definition : {};
  const count = 'count' in def && typeof def.count === 'number' ? def.count : null;
  return { id: row.id, name: row.name, count };
}

/** Reads saved donor segments honestly (DR-006); only mounts when `segments` is on the grid. */
function useSavedSegmentsRead(nonprofitId?: string): {
  saved: CardRead<SavedSegmentSummary>;
  retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ key: '', read: EMPTY_SEGMENTS });
  const scopeKey = nonprofitId ? `${nonprofitId}:${attempt}` : '';

  useEffect(() => {
    if (!nonprofitId) return undefined;
    let active = true;
    void listDonorSegments(nonprofitId)
      .then((res) => {
        if (!active) return;
        const read: CardRead<SavedSegmentSummary> = res.error
          ? { items: [], loading: false, error: res.error.message }
          : { items: res.data.map(toSegmentSummary), loading: false, error: null };
        setState({ key: scopeKey, read });
      })
      .catch((err: unknown) => {
        if (!active) return;
        const error = err instanceof Error ? err.message : 'Could not load saved segments.';
        setState({ key: scopeKey, read: { items: [], loading: false, error } });
      });
    return () => {
      active = false;
    };
  }, [nonprofitId, scopeKey]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  if (!nonprofitId) return { saved: EMPTY_SEGMENTS, retry };
  const saved = state.key === scopeKey ? state.read : { items: [], loading: true, error: null };
  return { saved, retry };
}

function frameState(
  face: PeopleFace,
  retry: () => void,
  title: string,
  importGiving?: () => void,
): CardState {
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'error') return { status: 'error', retry };
  if (face.state === 'ready') return { status: 'ready' };
  const action = importGiving
    ? { label: 'Import giving history', onClick: importGiving }
    : tabDoor('donors', 'Import giving history');
  return emptyCardState({ title, message: face.line, action });
}

function useCommitmentsState(): CardState {
  const { pledges } = useDonorCardData();
  const { retry } = useDonorPeople();
  return frameState(commitmentsFace(pledges, '1x1'), retry, 'No pledges yet');
}

function useDirectoryState(): CardState {
  const { people, retry } = useDonorPeople();
  const { importGiving } = useDonorsPage();
  return frameState(directoryFace(people, '1x1'), retry, 'No donors yet', importGiving);
}

function useSegmentsState(): CardState {
  const { nonprofitId, giving } = useDonorCardData();
  const { importGiving } = useDonorsPage();
  const { saved, retry } = useSavedSegmentsRead(nonprofitId);
  return frameState(segmentsFace(saved, giving, '1x1'), retry, 'No segments yet', importGiving);
}

function useNewDonorsState(): CardState {
  const { people, retry } = useDonorPeople();
  const { importGiving } = useDonorsPage();
  return frameState(newDonorsFace(people, '1x1'), retry, 'No new donors', importGiving);
}

function useCommitmentsChart(view: StencilView): ChartModel {
  const { pledges, asOf } = useDonorCardData();
  return commitmentsChartModel(pledges, asOf, view);
}

function useDirectoryRoster(view: StencilView): RosterModel {
  const { people } = useDonorPeople();
  return directoryRosterModel(people, view);
}

function useSegmentsFigure(view: StencilView): FigureModel {
  const { nonprofitId, giving } = useDonorCardData();
  const { saved } = useSavedSegmentsRead(nonprofitId);
  return segmentsFigureModel(saved, giving, view);
}

function useNewDonorsActions(view: StencilView): ActionsModel {
  const { people } = useDonorPeople();
  return newDonorsActionsModel(people, view);
}

export const commitmentsCard: CardModule = {
  card: defineCard({
    key: 'commitments',
    title: 'Pledges',
    page: 'donors',
    group: 'donor-detail',
    size: { min: s(1, 1), max: s(2, 1), presets: [s(1, 1), s(2, 1)], defaultSize: s(1, 1) },
  }),
  icon: CalendarClock,
  popup: { size: 'wide', ...COMMITMENTS_POPUP },
  useCardState: useCommitmentsState,
  stencil: { kind: 'chart', useModel: useCommitmentsChart },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useCommitmentsExpanded },
};

export const directoryCard: CardModule = {
  card: defineCard({
    key: 'directory',
    title: 'Directory',
    page: 'donors',
    group: 'donor-detail',
    size: {
      min: s(1, 1),
      max: s(2, 2),
      presets: [s(1, 1), s(2, 1), s(1, 2), s(2, 2)],
      defaultSize: s(1, 1),
    },
  }),
  icon: Users,
  popup: { size: 'wide', ...DIRECTORY_POPUP },
  useCardState: useDirectoryState,
  stencil: { kind: 'roster', useModel: useDirectoryRoster },
  expanded: { kind: 'dossier-split', shape: 'wide', useModel: useDirectoryExpanded },
};

export const segmentsCard: CardModule = {
  card: defineCard({
    key: 'segments',
    title: 'Segments',
    page: 'donors',
    group: 'donor-detail',
    size: { min: s(1, 1), max: s(2, 1), presets: [s(1, 1), s(2, 1)], defaultSize: s(1, 1) },
  }),
  icon: Activity,
  popup: { size: 'wide', ...SEGMENTS_POPUP },
  useCardState: useSegmentsState,
  stencil: { kind: 'figure', useModel: useSegmentsFigure },
  expanded: { kind: 'creator-studio', shape: 'wide', useModel: useSegmentsExpanded },
};

export const newDonorsCard: CardModule = {
  card: defineCard({
    key: 'new-donors',
    title: 'New donors',
    page: 'donors',
    group: 'donor-detail',
    size: {
      min: s(1, 1),
      max: s(2, 2),
      presets: [s(1, 1), s(2, 1), s(1, 2), s(2, 2)],
      defaultSize: s(1, 1),
    },
  }),
  icon: UserPlus,
  popup: { size: 'lg', ...NEW_DONORS_POPUP },
  useCardState: useNewDonorsState,
  stencil: { kind: 'actions', useModel: useNewDonorsActions },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: useNewDonorsExpanded },
};
