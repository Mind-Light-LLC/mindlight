import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  resolveRoomLayout,
  stakeholderWorkspacesApi,
  type CardLayoutInput,
  type CardSizeSpan,
  type ResolvedRoomCard,
  type StakeholderCardLayout,
  type StakeholderRoomDefinition,
  type WorkspaceStakeholderKind,
} from '@api';
import {
  EMPTY_STAKEHOLDER_BUNDLE,
  type StakeholderRoomLiveBundle,
} from './stakeholderCardProjections';
import { buildTestOrgSampleBundle } from './testOrgSampleBundles';

export function resolveStakeholderInitialBundle(params: {
  initialBundle?: Partial<StakeholderRoomLiveBundle>;
  testOrgPreviewSampleMode?: boolean;
  kind: WorkspaceStakeholderKind;
  targetNonprofitId: string | null;
  displayOrgName: string;
}): Partial<StakeholderRoomLiveBundle> | undefined {
  if (params.initialBundle !== undefined) return params.initialBundle;
  if (params.testOrgPreviewSampleMode === true) {
    return buildTestOrgSampleBundle(
      params.kind,
      params.targetNonprofitId ?? 'mind-light-test-nonprofit',
      params.displayOrgName,
    );
  }
  if (params.testOrgPreviewSampleMode === false) return EMPTY_STAKEHOLDER_BUNDLE;
  return undefined;
}

const PREVIEW_LAYOUT_STORAGE_PREFIX = 'ml_preview_card_layout_v1:';

function readPreviewCardLayouts(scopeId: string | null, roomKey: string): CardLayoutInput[] | null {
  if (!scopeId || !scopeId.includes(':preview:')) return null;
  try {
    const raw = globalThis.localStorage?.getItem(
      `${PREVIEW_LAYOUT_STORAGE_PREFIX}${scopeId}:${roomKey}`,
    );
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CardLayoutInput[]) : null;
  } catch {
    return null;
  }
}

function writePreviewCardLayouts(
  scopeId: string,
  roomKey: string,
  next: readonly CardLayoutInput[],
): void {
  try {
    globalThis.localStorage?.setItem(
      `${PREVIEW_LAYOUT_STORAGE_PREFIX}${scopeId}:${roomKey}`,
      JSON.stringify(next),
    );
  } catch {
    /* ignore storage quota or private browsing errors */
  }
}

export function useRoomCardArrangement(params: {
  scopeId: string | null;
  activeRoom: StakeholderRoomDefinition;
  persistedLayouts: readonly StakeholderCardLayout[];
  onNotify: { success: (msg: string) => unknown; error: (msg: string) => unknown };
}) {
  const { scopeId, activeRoom, persistedLayouts, onNotify } = params;
  const [localLayouts, setLocalLayouts] = useState<CardLayoutInput[] | null>(() =>
    readPreviewCardLayouts(scopeId, activeRoom.key),
  );

  useEffect(() => {
    setLocalLayouts(readPreviewCardLayouts(scopeId, activeRoom.key));
  }, [activeRoom.key, scopeId]);

  const resolvedCards = useMemo<ResolvedRoomCard[]>(() => {
    const rows =
      localLayouts?.map((item) => ({
        cardKey: item.cardKey,
        sizeSpan: item.sizeSpan,
        positionIndex: item.positionIndex,
        hidden: Boolean(item.hidden),
      })) ?? persistedLayouts;
    return resolveRoomLayout(activeRoom, rows);
  }, [activeRoom, localLayouts, persistedLayouts]);

  const persistLayouts = useCallback(
    async (next: CardLayoutInput[], successMsg: string) => {
      setLocalLayouts(next);
      if (!scopeId) return;
      if (scopeId.includes(':preview:')) {
        writePreviewCardLayouts(scopeId, activeRoom.key, next);
        onNotify.success(successMsg);
        return;
      }
      try {
        await stakeholderWorkspacesApi.saveCardLayouts(scopeId, activeRoom.key, next);
        onNotify.success(successMsg);
      } catch (err) {
        onNotify.error(err instanceof Error ? err.message : 'Could not save card layout.');
      }
    },
    [activeRoom.key, onNotify, scopeId],
  );

  const updateCardLayout = useCallback(
    (cardKey: string, patch: { sizeSpan?: CardSizeSpan; hidden?: boolean }, msg: string) => {
      const next: CardLayoutInput[] = resolvedCards.map((item, idx) => ({
        cardKey: item.definition.key,
        sizeSpan:
          item.definition.key === cardKey && patch.sizeSpan ? patch.sizeSpan : item.sizeSpan,
        positionIndex: idx,
        hidden:
          item.definition.key === cardKey && patch.hidden !== undefined
            ? patch.hidden
            : item.hidden,
      }));
      void persistLayouts(next, msg);
    },
    [persistLayouts, resolvedCards],
  );

  return {
    resolvedCards,
    visibleCards: resolvedCards.filter((c) => !c.hidden),
    hiddenCards: resolvedCards.filter((c) => c.hidden),
    persistLayouts,
    updateCardLayout,
  };
}
