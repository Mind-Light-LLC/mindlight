import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  assistantActions,
  boardItemsApi,
  outboundMessagesApi,
  type BoardItems,
  type OutboundMessageRow,
} from '@api';
import { useToast } from '@components/ui/Toast';
import { FocusedWorkItemSheet, useAgentTaskLedger } from '@features/agent-tasks';
import {
  EnquiriesPanel,
  isOutboundApprovalEnabled,
  OutboundApprovalCard,
  OutboundApprovalQueue,
  PendingWorkList,
} from '@features/outbound';
import { colors, typography } from '@styles/tokens';
import type { TeamRosterRow } from '../routing/routingModel';
import {
  BoardApprovalRuleBanner,
  BoardColumn,
  BoardHeaderCard,
  ORDERED_BOARD_STAGES,
} from './BoardColumn';
import {
  applyFilter,
  buildBoard,
  cardsByStage,
  viewerFromTeam,
  waitsOnViewer,
  type BoardCard,
  type BoardFilter,
  type BoardStage,
} from './boardModel';

const BOARD_ACCENT = 'var(--ml-color-accent-gold, #8b6c2f)';
const PENDING_OUTBOUND: ReadonlyArray<OutboundMessageRow['status']> = ['staged', 'drafted'];

export interface BoardSubtabProps {
  nonprofitId: string;
  team: TeamRosterRow[];
  userId: string | null | undefined;
  onShowRouting: () => void;
}

function BoardWorkItemInspector({
  nonprofitId,
  userId,
  viewerCanApprove,
  workItemId,
  onBoardRefresh,
}: {
  nonprofitId: string;
  userId: string | null;
  viewerCanApprove: boolean;
  workItemId: string;
  onBoardRefresh: () => void;
}): JSX.Element {
  const { records, loading, error, refetch } = useAgentTaskLedger(nonprofitId, viewerCanApprove);
  const handleDecided = useCallback(() => {
    refetch();
    onBoardRefresh();
  }, [refetch, onBoardRefresh]);
  return (
    <FocusedWorkItemSheet
      records={records}
      loading={loading}
      error={error}
      userId={userId}
      viewerCanApprove={viewerCanApprove}
      onDecided={handleDecided}
      onRetry={refetch}
      focusedWorkItemId={workItemId}
    />
  );
}

export function BoardSubtab({
  nonprofitId,
  team,
  userId,
  onShowRouting,
}: BoardSubtabProps): JSX.Element {
  const toast = useToast();
  const outboundEnabled = isOutboundApprovalEnabled();
  const [items, setItems] = useState<BoardItems | null>(null);
  const [outboundRows, setOutboundRows] = useState<OutboundMessageRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<BoardFilter>('everyone');
  const [busyCardId, setBusyCardId] = useState<string | null>(null);
  const [showOutboundLog, setShowOutboundLog] = useState(false);
  const [inspection, setInspection] = useState<{ id: string; nonce: number } | null>(null);

  const handleInspect = useCallback((card: BoardCard) => {
    if (card.kind !== 'work_item') return;
    setInspection((prev) => ({ id: card.sourceId, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const load = useCallback(async () => {
    const [boardRes, outboundRes] = await Promise.all([
      boardItemsApi.list(nonprofitId),
      outboundEnabled
        ? outboundMessagesApi.listForNonprofit(nonprofitId)
        : Promise.resolve({ data: [] as OutboundMessageRow[], error: null }),
    ]);
    if (boardRes.error || !boardRes.data) {
      setLoadError('Could not load the board.');
      setItems({ tasks: [], workItems: [] });
    } else {
      setLoadError(null);
      setItems(boardRes.data);
    }
    if (!outboundRes.error && outboundRes.data) setOutboundRows(outboundRes.data);
  }, [nonprofitId, outboundEnabled]);

  useEffect(() => {
    void load();
  }, [load]);

  const viewer = useMemo(() => viewerFromTeam(team, userId), [team, userId]);
  const cards = useMemo(
    () => (items ? buildBoard(items, team, viewer) : []),
    [items, team, viewer],
  );
  const grouped = useMemo(
    () => cardsByStage(applyFilter(cards, filter, viewer)),
    [cards, filter, viewer],
  );
  const pendingOutbound = useMemo(
    () => outboundRows.filter((row) => PENDING_OUTBOUND.includes(row.status)),
    [outboundRows],
  );
  const failedOutbound = useMemo(
    () => outboundRows.filter((row) => row.status === 'failed'),
    [outboundRows],
  );
  const onMyDesk = cards.filter((c) => waitsOnViewer(c, viewer)).length + pendingOutbound.length;

  const handleMove = async (card: BoardCard, to: BoardStage) => {
    if (busyCardId) return;
    setBusyCardId(card.id);
    const { error } = await boardItemsApi.moveTask(card.sourceId, to);
    setBusyCardId(null);
    if (error) {
      toast.error(
        /row-level security|42501/i.test(error.message)
          ? 'Only the person a task is assigned to, or who assigned it, can move it.'
          : error.message || 'Could not move that task.',
      );
      return;
    }
    await load();
  };

  const handleApprove = async (card: BoardCard) => {
    if (busyCardId) return;
    setBusyCardId(card.id);
    try {
      const res = await assistantActions.executeWorkItem(card.sourceId, {
        userId: userId ?? undefined,
      });
      if (res.success) toast.success(`Approved "${card.title}".`);
      else toast.error(res.message || 'Could not approve that.');
    } catch {
      toast.error('Could not approve that. Try again in a moment.');
    } finally {
      setBusyCardId(null);
      await load();
    }
  };

  const handleSendBack = async (card: BoardCard) => {
    if (busyCardId) return;
    setBusyCardId(card.id);
    try {
      const res = await assistantActions.rejectWorkItem(card.sourceId, {
        note: 'Sent back from the Board.',
        expectedEntityVersion: card.entityVersion,
      });
      const failed = res && typeof res === 'object' && 'error' in res && Boolean(res.error);
      if (failed) toast.error('Could not send that back. It may already be decided.');
      else toast.success(`Sent back "${card.title}".`);
    } catch {
      toast.error('Could not send that back. It may already be decided.');
    } finally {
      setBusyCardId(null);
      await load();
    }
  };

  if (items === null) {
    return (
      <p style={{ fontFamily: typography.family, color: colors.textSecondary }}>
        Loading the board...
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <BoardHeaderCard
        accent={BOARD_ACCENT}
        filter={filter}
        onMyDesk={onMyDesk}
        onFilterChange={setFilter}
        onShowRouting={onShowRouting}
      />
      <BoardApprovalRuleBanner
        accent={BOARD_ACCENT}
        outboundEnabled={outboundEnabled}
        showOutboundLog={showOutboundLog}
        onToggleOutboundLog={() => setShowOutboundLog((v) => !v)}
      />
      {loadError ? (
        <div role="alert" style={{ color: colors.warningDark, fontSize: '0.85rem' }}>
          {loadError}
        </div>
      ) : null}
      <div
        data-testid="board-columns"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
          gap: '0.75rem',
          alignItems: 'start',
        }}
      >
        {ORDERED_BOARD_STAGES.map((stage) => {
          const isWaiting = stage.id === 'waiting';
          return (
            <BoardColumn
              key={stage.id}
              stage={stage.id}
              label={stage.label}
              cards={grouped[stage.id]}
              busyCardId={busyCardId}
              accent={BOARD_ACCENT}
              onMove={(card, to) => void handleMove(card, to)}
              onApprove={(card) => void handleApprove(card)}
              onSendBack={(card) => void handleSendBack(card)}
              onInspect={handleInspect}
              onShowRouting={onShowRouting}
              extraCount={isWaiting ? pendingOutbound.length : 0}
              extraCards={
                isWaiting && pendingOutbound.length > 0 ? (
                  <div
                    data-testid="board-outbound-waiting"
                    style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}
                  >
                    {pendingOutbound.map((row) => (
                      <OutboundApprovalCard
                        key={row.id}
                        message={row}
                        nonprofitId={nonprofitId}
                        onChanged={() => void load()}
                      />
                    ))}
                  </div>
                ) : undefined
              }
            />
          );
        })}
      </div>
      {outboundEnabled && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <EnquiriesPanel nonprofitId={nonprofitId} onStaged={() => void load()} />
          <PendingWorkList nonprofitId={nonprofitId} onStaged={() => void load()} />
          {failedOutbound.length > 0 && (
            <div data-testid="board-outbound-failed">
              {failedOutbound.map((row) => (
                <OutboundApprovalCard
                  key={row.id}
                  message={row}
                  nonprofitId={nonprofitId}
                  onChanged={() => void load()}
                />
              ))}
            </div>
          )}
          {showOutboundLog && <OutboundApprovalQueue nonprofitId={nonprofitId} />}
        </div>
      )}
      {inspection ? (
        <BoardWorkItemInspector
          key={inspection.nonce}
          nonprofitId={nonprofitId}
          userId={userId ?? null}
          viewerCanApprove={viewer.canDecide}
          workItemId={inspection.id}
          onBoardRefresh={() => void load()}
        />
      ) : null}
    </div>
  );
}
