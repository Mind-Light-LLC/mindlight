/**
 * Programs (`directory`), pages.md: 2x1 to 4x2, default 2x2. Its closed stencil is `roster`
 * backed by `directoryRosterModel`; its expanded stencil is `media-gallery` (wide) with
 * status filtering, create/edit doors, governed archive/delete, and MealConnect pickup
 * processing.
 */
import { useCallback, useEffect, useState } from 'react';
import { Layers } from 'lucide-react';
import {
  inferSb1383Category,
  listMealConnectInventory,
  processMealConnectPickup,
  type MealConnectPickupRow,
} from '@api';
import { PHIL_LAUNCH_INTEGRATION_EVENT } from '@features/phil';
import { cardSize, defineCard } from '@features/widgets';
import type {
  CardModule,
  CardState,
  ExpandedActionEvent,
  ExpandedChipEvent,
  ExpandedStencilContext,
  MediaGalleryModel,
  RosterModel,
  StencilView,
} from '@features/widgets';
import { useResourceLimit } from '@hooks/useResourceLimit';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { useProgramsPageData } from '../../data/programsPageContext';
import { faceState } from '../CardFace';
import {
  buildDirectoryExpandedModel,
  type DirectoryStatusLens,
  type DirectoryViewMode,
} from './directoryExpanded';
import { directoryFace, directoryRosterModel } from './directoryFace';

const STATUS_LENSES = new Set<DirectoryStatusLens>(['all', 'active', 'planning', 'paused']);
const VIEW_MODES = new Set<DirectoryViewMode>(['manage', 'archive', 'delete', 'mealconnect']);

function launchMealConnectConnect(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(PHIL_LAUNCH_INTEGRATION_EVENT, {
      detail: { provider: 'mealconnect', label: 'MealConnect', handled: false },
    }),
  );
}

function useDirectoryState(): CardState {
  const data = useProgramsPageData();
  const doors = data.bodies?.doors;
  const create = doors ? { label: 'Create a program', onClick: doors.onCreate } : undefined;
  return faceState(directoryFace(data, '1x1'), data.retry, create);
}

function useDirectoryRoster(view: StencilView): RosterModel {
  const data = useProgramsPageData();
  return directoryRosterModel(data, view);
}

function useDirectoryExpanded(ctx: ExpandedStencilContext): MediaGalleryModel {
  const data = useProgramsPageData();
  const { isAtLimit } = useResourceLimit('programs', data.programs.length);
  const initialItem = ctx.initialFilter?.item ?? null;
  const [statusLens, setStatusLens] = useState<DirectoryStatusLens>('all');
  const [viewMode, setViewMode] = useState<DirectoryViewMode>('manage');
  const [focusedProgramId, setFocusedProgramId] = useState<string | null>(initialItem);
  const [pickups, setPickups] = useState<MealConnectPickupRow[]>([]);
  const [processedIds, setProcessedIds] = useState<Set<string>>(() => new Set());
  const [pickupsLoading, setPickupsLoading] = useState(false);
  const [pickupsError, setPickupsError] = useState<string | null>(null);

  useEffect(() => {
    setFocusedProgramId(initialItem);
  }, [initialItem]);

  useEffect(() => {
    if (viewMode !== 'mealconnect' || !data.nonprofitId || !data.bodies) return;
    let active = true;
    setPickupsLoading(true);
    setPickupsError(null);
    void listMealConnectInventory(data.nonprofitId)
      .then((res) => {
        if (!active) return;
        setPickups(res.pickups);
        if (res.error) setPickupsError(res.error.message);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setPickupsError(err instanceof Error ? err.message : 'Could not load MealConnect pickups.');
      })
      .finally(() => {
        if (active) setPickupsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [data.bodies, data.nonprofitId, viewMode]);

  const onSelectChip = useCallback((event: ExpandedChipEvent) => {
    if (event.groupId === 'lens' && STATUS_LENSES.has(event.chipId as DirectoryStatusLens)) {
      setFocusedProgramId(null);
      setStatusLens(event.chipId as DirectoryStatusLens);
      return;
    }
    if (event.groupId === 'view' && VIEW_MODES.has(event.chipId as DirectoryViewMode)) {
      setViewMode(event.chipId as DirectoryViewMode);
    }
  }, []);

  const onAction = useCallback(
    async (event: ExpandedActionEvent) => {
      if (event.actionId === 'open-programs') {
        ctx.collapse();
        dispatchDashboardTabNavigation('programs:directory', 'Open Programs');
        return;
      }
      if (event.actionId === 'browse-templates') {
        ctx.open('templates');
        return;
      }
      if (event.actionId === 'review-triage') {
        ctx.open('intake');
        return;
      }
      if (event.actionId === 'open-enrolled') {
        ctx.open('enrolled');
        return;
      }
      if (event.actionId === 'sync-mealconnect') {
        launchMealConnectConnect();
        return;
      }
      if (event.actionId === 'create-program') {
        data.bodies?.doors?.onCreate();
        return;
      }
      if (event.actionId === 'process-pickup' && event.itemId) {
        const pickup = pickups.find((p) => p.id === event.itemId);
        const targetProgram =
          data.programs.find((p) => /recovery|rescue|pantry|food/i.test(p.name)) ??
          data.programs[0];
        if (!pickup || !targetProgram || !data.nonprofitId) return;
        const res = await processMealConnectPickup({
          nonprofitId: data.nonprofitId,
          programId: targetProgram.id,
          pickup,
          receivedLb: pickup.quantityLb,
          sb1383Category: inferSb1383Category(pickup.category),
        });
        if (res.error) {
          setPickupsError(res.error.message);
          return;
        }
        setProcessedIds((prev) => new Set(prev).add(pickup.id));
        ctx.onDataMutated?.(['directory']);
        data.retry();
        return;
      }
      if (!event.itemId || !data.bodies) return;
      const program = data.programs.find((p) => p.id === event.itemId);
      if (!program) return;
      if (event.actionId === 'edit-program') {
        data.bodies.doors?.onEdit(program);
      } else if (event.actionId === 'archive-program') {
        await data.bodies.onArchive(program);
        ctx.onDataMutated?.(['directory', 'enrolled']);
        data.retry();
      } else if (event.actionId === 'delete-program') {
        await data.bodies.onDelete(program);
        ctx.onDataMutated?.(['directory', 'enrolled']);
        data.retry();
      }
    },
    [ctx, data, pickups],
  );

  return buildDirectoryExpandedModel({
    data,
    visibility: ctx.visibility,
    statusLens,
    viewMode,
    focusedProgramId,
    atProgramLimit: Boolean(isAtLimit),
    pickups,
    processedPickupIds: processedIds,
    pickupsLoading,
    pickupsError,
    handlers: { onSelectChip, onAction },
  });
}

export const directoryCard: CardModule = {
  card: defineCard({
    key: 'directory',
    title: 'Programs',
    page: 'programs',
    group: 'programs',
    hasSummaryFace: true,
    size: {
      min: cardSize(2, 1),
      max: cardSize(4, 2),
      presets: [cardSize(2, 1), cardSize(2, 2), cardSize(4, 2)],
      defaultSize: cardSize(2, 2),
    },
  }),
  icon: Layers,
  popup: {
    size: 'full',
    sentence: 'Every program you run, with its status, its lead and its place on the map.',
    source: 'From your program records, your team and the giving map.',
  },
  useCardState: useDirectoryState,
  stencil: { kind: 'roster', useModel: useDirectoryRoster },
  expanded: {
    kind: 'media-gallery',
    shape: 'wide',
    useModel: useDirectoryExpanded,
  },
};
