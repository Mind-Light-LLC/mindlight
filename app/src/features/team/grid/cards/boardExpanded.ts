/**
 * Expanded stencil hook for Team's `board` (`dossier-split`) card. Reads live board items
 * from `useTeamPageData` and routes approvals, rejections, and task moves through
 * `assistantActions` and `boardItemsApi`.
 */
import { useCallback, useMemo, useState } from 'react';
import { assistantActions, boardItemsApi } from '@api';
import {
  clampStencilText,
  type DossierSplitModel,
  type ExpandedAction,
  type ExpandedActionEvent,
  type ExpandedChipEvent,
  type ExpandedStencilContext,
} from '@features/widgets';
import {
  BOARD_FILTERS,
  BOARD_STAGES,
  applyFilter,
  buildBoard,
  cardsByStage,
  shortDate,
  viewerFromTeam,
  waitsOnViewer,
  type BoardCard,
  type BoardFilter,
  type BoardStage,
} from '../../internal/components/board/boardModel';
import { useTeamPageData } from '../data/TeamPageDataProvider';
import { plural } from './faceModel';
import { BOARD_EMPTY } from './teamEmptyCopy';

const STAGE_LABEL: Readonly<Record<BoardStage, string>> = {
  open: 'Open',
  in_progress: 'In progress',
  waiting: 'Waiting',
  done: 'Done',
};

function isBoardStage(value: string | undefined): value is BoardStage {
  return value === 'open' || value === 'in_progress' || value === 'waiting' || value === 'done';
}

function waitingLabel(card: BoardCard): string {
  if (!card.waitingOn) return card.personName ?? 'Team';
  if (card.waitingOn.kind === 'unrouted') return 'Unrouted';
  return card.waitingOn.name;
}

function boardActionsFor(card: BoardCard, busy: boolean): ExpandedAction[] {
  if (card.kind === 'work_item') {
    if (!card.decision?.allowed) return [];
    const safeTitle = clampStencilText(card.title, 'rowTitle');
    return [
      {
        id: 'approve',
        label: 'Approve',
        tone: 'primary',
        disabled: busy,
        confirm: {
          prompt: `Approve "${safeTitle}" and run it now?`,
          confirmLabel: 'Approve',
        },
      },
      {
        id: 'send_back',
        label: 'Send back',
        tone: 'outline',
        disabled: busy,
        confirm: {
          prompt: `Send "${safeTitle}" back to the team without running it?`,
          confirmLabel: 'Send back',
        },
      },
    ];
  }
  return card.moves.map((move) => ({
    id: `move:${move.to}`,
    label: clampStencilText(move.label, 'cta'),
    tone: move.to === 'done' ? 'primary' : 'outline',
    disabled: busy,
  }));
}

export function useBoardExpandedModel(ctx: ExpandedStencilContext): DossierSplitModel {
  const data = useTeamPageData();
  const initialStage = isBoardStage(ctx.initialFilter?.category)
    ? ctx.initialFilter.category
    : 'all';
  const [filter, setFilter] = useState<BoardFilter>('everyone');
  const [stageView, setStageView] = useState<'all' | BoardStage>(initialStage);
  const [selectedId, setSelectedId] = useState<string | null>(ctx.initialFilter?.item ?? null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const viewer = useMemo(() => viewerFromTeam(data.team, data.userId), [data.team, data.userId]);
  const allCards = useMemo(
    () => (data.board ? buildBoard(data.board, data.team, viewer) : []),
    [data.board, data.team, viewer],
  );
  const visibleCards = useMemo(() => {
    const filtered = applyFilter(allCards, filter, viewer);
    return stageView === 'all' ? filtered : filtered.filter((c) => c.stage === stageView);
  }, [allCards, filter, stageView, viewer]);

  const activeId =
    selectedId && visibleCards.some((c) => c.id === selectedId)
      ? selectedId
      : (visibleCards[0]?.id ?? null);
  const activeCard = visibleCards.find((c) => c.id === activeId) ?? null;

  const handleAction = useCallback(
    async (event: ExpandedActionEvent) => {
      if (event.actionId === 'open_routing') {
        ctx.open('routing');
        return;
      }
      if (ctx.readOnlyActor || ctx.visibility === 'summary') return;
      const target = visibleCards.find((c) => c.id === (event.itemId ?? activeId));
      if (!target || busy) return;
      setBusy(true);
      setActionError(null);
      try {
        if (event.actionId === 'approve' && target.kind === 'work_item') {
          const res = await assistantActions.executeWorkItem(target.sourceId, {
            userId: data.userId ?? undefined,
          });
          if (!res.success) setActionError(res.message || 'Could not approve that item.');
        } else if (event.actionId === 'send_back' && target.kind === 'work_item') {
          const res = await assistantActions.rejectWorkItem(target.sourceId, {
            note: 'Sent back from the Board.',
            expectedEntityVersion: target.entityVersion,
          });
          if (res && typeof res === 'object' && 'error' in res && res.error) {
            setActionError('Could not send that item back.');
          }
        } else if (event.actionId.startsWith('move:') && target.kind === 'task') {
          const to = event.actionId.slice(5) as BoardStage;
          const { error } = await boardItemsApi.moveTask(target.sourceId, to);
          if (error) setActionError(error.message || 'Could not move that task.');
        }
        data.retry();
        ctx.onDataMutated?.(['board']);
      } catch {
        setActionError('Could not update that board item right now.');
      } finally {
        setBusy(false);
      }
    },
    [activeId, busy, ctx, data, visibleCards],
  );

  const handleSelectChip = useCallback((event: ExpandedChipEvent) => {
    if (event.groupId === 'lens') setFilter(event.chipId as BoardFilter);
    if (event.groupId === 'view') setStageView(event.chipId as 'all' | BoardStage);
  }, []);

  if (data.reads.board.state === 'loading') {
    return {
      loading: true,
      listTitle: 'Board items',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: BOARD_EMPTY.message ?? 'Nothing on the board.',
    };
  }
  if (data.reads.board.state === 'failed' || !data.board) {
    return {
      error: data.reads.board.error ?? 'Could not load the board.',
      listTitle: 'Board items',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: BOARD_EMPTY.message ?? 'Nothing on the board.',
    };
  }

  const waitingCount =
    allCards.filter((c) => waitsOnViewer(c, viewer)).length + (data.pendingOutbound ?? 0);

  if (ctx.visibility === 'summary') {
    const grouped = cardsByStage(allCards);
    const summaryItems = BOARD_STAGES.map((stage) => ({
      id: stage.id,
      title: stage.label,
      sub: `${grouped[stage.id].length} ${plural(grouped[stage.id].length, 'item', 'items')}`,
      badge: `${grouped[stage.id].length}`,
    }));
    return {
      headline: `${allCards.length}`,
      statusPill: `${waitingCount} waiting`,
      listTitle: 'Board totals',
      items: summaryItems,
      selectedId: summaryItems[0]?.id ?? null,
      detail: {
        eyebrow: 'Summary view',
        title: 'Totals only',
        subtitle: 'Individual tasks, assignees, and notes are hidden at summary visibility.',
        pairs: BOARD_STAGES.map((s) => ({ label: s.label, value: `${grouped[s.id].length}` })),
        actions: [],
      },
      zeroLine: BOARD_EMPTY.message ?? 'Nothing on the board.',
    };
  }

  return {
    headline: `${allCards.length}`,
    statusPill: data.pendingOutbound === null ? 'Outbound unknown' : `${waitingCount} waiting`,
    error: actionError ?? undefined,
    lens: {
      chips: BOARD_FILTERS.map((f) => ({ id: f.id, label: f.label })),
      activeId: filter,
    },
    views: {
      chips: [
        { id: 'all', label: 'All stages' },
        ...BOARD_STAGES.map((s) => ({ id: s.id, label: STAGE_LABEL[s.id] })),
      ],
      activeId: stageView,
    },
    headerActions: [{ id: 'open_routing', label: 'Open routing', tone: 'quiet' }],
    listTitle: `Board (${visibleCards.length})`,
    items: visibleCards.map((card) => ({
      id: card.id,
      title: clampStencilText(card.title, 'rowTitle'),
      sub: clampStencilText(
        waitsOnViewer(card, viewer) ? 'Waiting on you' : waitingLabel(card),
        'rowTitle',
      ),
      badge: STAGE_LABEL[card.stage],
    })),
    selectedId: activeId,
    detail: activeCard
      ? {
          eyebrow: clampStencilText(
            activeCard.capability ?? STAGE_LABEL[activeCard.stage],
            'eyebrow',
          ),
          title: activeCard.title,
          subtitle: activeCard.detail ?? 'No extra notes recorded on this item.',
          pairs: [
            { label: 'Stage', value: STAGE_LABEL[activeCard.stage] },
            { label: 'Owner', value: waitingLabel(activeCard) },
            { label: 'Priority', value: activeCard.priority || 'Normal' },
            {
              label: 'Due',
              value: activeCard.dueDate ? shortDate(activeCard.dueDate) : 'No due date',
            },
          ],
          actions: boardActionsFor(activeCard, busy),
        }
      : null,
    handlers: {
      onSelectItem: setSelectedId,
      onSelectChip: handleSelectChip,
      onAction: handleAction,
    },
    zeroLine: BOARD_EMPTY.message ?? 'Nothing on the board.',
  };
}
