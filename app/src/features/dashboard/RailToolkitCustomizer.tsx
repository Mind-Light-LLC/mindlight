import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { useToolkitFourRoomsInputs } from './FourRoomsCornerButtons';
import {
  addCustomWorkspaceToToolkit,
  applyRailToolkitOrder,
  dropPillOnTargetInToolkit,
  emptyRailToolkitConfig,
  isCustomizedRailToolkit,
  loadRailToolkitConfig,
  movePillBetweenGroups,
  removeCustomWorkspaceFromToolkit,
  reorderPillInToolkit,
  saveRailToolkitConfig,
  updateCustomWorkspaceInToolkit,
  type BaseWorkspaceId,
  type RailGroupTarget,
  type RailPillLike,
  type RailToolkitConfig,
} from './railToolkitLayout';

export function useRailToolkit<T extends RailPillLike & { icon: unknown }>(
  orgStorageKey: string,
  defaultSplit: { primary: readonly T[]; more: readonly T[] },
  catalogPills: readonly T[],
  setActiveTab: (tabId: string) => void,
  options?: { skipFourRoomsOverride?: boolean },
) {
  const {
    storageKey,
    defaultSplit: effSplit,
    catalog,
  } = useToolkitFourRoomsInputs(
    orgStorageKey,
    defaultSplit,
    catalogPills,
    options?.skipFourRoomsOverride,
  );
  const [config, setConfig] = useState<RailToolkitConfig>(() => loadRailToolkitConfig(storageKey));
  const [selectedCustomId, setSelectedCustomId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const pressedIdRef = useRef<string | null>(null);
  const suppressClickIdRef = useRef<string | null>(null);
  const holdTimerRef = useRef<number | null>(null);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const endDrag = useCallback(() => {
    clearHoldTimer();
    pressedIdRef.current = null;
    setDraggingId(null);
    setDragOverId(null);
  }, [clearHoldTimer]);

  useEffect(() => {
    setConfig(loadRailToolkitConfig(storageKey));
  }, [storageKey]);

  useEffect(() => {
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('mouseup', endDrag);
    return () => {
      endDrag();
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('mouseup', endDrag);
    };
  }, [endDrag]);

  const update = (next: RailToolkitConfig) => {
    setConfig(next);
    saveRailToolkitConfig(storageKey, next);
  };

  const customPills: T[] = config.customWorkspaces.map((cw) => ({
    ...(catalog.find((p) => p.id === cw.baseWorkspace) ?? catalog[0]),
    id: cw.id,
    label: cw.label,
    railGroup: cw.group,
  }));

  const { primary, more } = applyRailToolkitOrder(
    effSplit.primary,
    effSplit.more,
    customPills,
    config,
  );
  const primaryIds = primary.map((p) => p.id);
  const moreIds = more.map((p) => p.id);

  const moveToGroup = (pillId: string, targetGroup: RailGroupTarget) =>
    update(movePillBetweenGroups(config, primaryIds, moreIds, pillId, targetGroup));
  const reorder = (pillId: string, direction: 'up' | 'down') =>
    update(reorderPillInToolkit(config, primaryIds, moreIds, pillId, direction));
  const dropOnTarget = (draggedId: string, targetId: string) =>
    update(dropPillOnTargetInToolkit(config, primaryIds, moreIds, draggedId, targetId));

  const activeDrag = () => pressedIdRef.current ?? draggingId;
  const droppedId = (e: DragEvent<HTMLElement>) =>
    e.dataTransfer?.getData?.('text/plain') || activeDrag();

  const getPillDragProps = (pillId: string) => {
    const canDrag = pillId !== 'home';
    return {
      draggable: canDrag,
      'data-dragging': draggingId === pillId ? 'true' : undefined,
      'data-drag-over': dragOverId === pillId && draggingId !== pillId ? 'true' : undefined,
      onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
        if (!canDrag || (typeof e.button === 'number' && e.button !== 0)) return;
        pressedIdRef.current = pillId;
        suppressClickIdRef.current = null;
        clearHoldTimer();
        holdTimerRef.current = window.setTimeout(() => {
          if (pressedIdRef.current === pillId) setDraggingId(pillId);
        }, 150);
      },
      onPointerEnter: () => {
        const active = activeDrag();
        if (!active || active === pillId) return;
        suppressClickIdRef.current = active;
        setDraggingId(active);
        setDragOverId(pillId);
        dropOnTarget(active, pillId);
      },
      onPointerUp: endDrag,
      onDragStart: (e: DragEvent<HTMLButtonElement>) => {
        if (!canDrag) {
          e.preventDefault();
          return;
        }
        clearHoldTimer();
        pressedIdRef.current = pillId;
        suppressClickIdRef.current = pillId;
        setDraggingId(pillId);
        e.dataTransfer?.setData?.('text/plain', pillId);
      },
      onDragOver: (e: DragEvent<HTMLButtonElement>) => {
        e.preventDefault();
        const active = activeDrag();
        if (active && active !== pillId) (e.stopPropagation(), setDragOverId(pillId));
      },
      onDrop: (e: DragEvent<HTMLButtonElement>) => {
        e.preventDefault();
        e.stopPropagation();
        const active = droppedId(e);
        if (active && active !== pillId)
          ((suppressClickIdRef.current = null), dropOnTarget(active, pillId));
        endDrag();
      },
      onDragEnd: () => ((suppressClickIdRef.current = null), endDrag()),
      onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => {
        if (!canDrag || !e.altKey) return;
        if (e.shiftKey) {
          if (e.key === 'ArrowUp' && moreIds.includes(pillId))
            (e.preventDefault(), moveToGroup(pillId, 'primary'));
          else if (e.key === 'ArrowDown' && primaryIds.includes(pillId))
            (e.preventDefault(), moveToGroup(pillId, 'more'));
          return;
        }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          reorder(pillId, e.key === 'ArrowUp' ? 'up' : 'down');
        }
      },
    };
  };

  const accepts = (id: string | null, sourceIds?: readonly string[]): id is string =>
    Boolean(id && id !== 'home' && (!sourceIds || sourceIds.includes(id)));

  const makeDropZone = <E extends HTMLElement = HTMLElement>(
    group: RailGroupTarget,
    sourceIds?: readonly string[],
  ) => ({
    'data-drag-over': dragOverId === group ? 'true' : undefined,
    onPointerEnter: () => {
      const active = activeDrag();
      if (!accepts(active, sourceIds)) return;
      suppressClickIdRef.current = active;
      setDraggingId(active);
      setDragOverId(group);
      moveToGroup(active, group);
    },
    onPointerUp: endDrag,
    onDragOver: (e: DragEvent<E>) => {
      if (accepts(activeDrag(), sourceIds))
        (e.preventDefault(), e.stopPropagation(), setDragOverId(group));
    },
    onDrop: (e: DragEvent<E>) => {
      const active = droppedId(e);
      if (accepts(active, sourceIds)) {
        e.preventDefault();
        e.stopPropagation();
        suppressClickIdRef.current = null;
        moveToGroup(active, group);
      }
      endDrag();
    },
  });

  return {
    config,
    primary,
    more,
    hasCustomConfig: isCustomizedRailToolkit(config),
    selectedCustomId,
    setSelectedCustomId,
    draggingId,
    dragOverId,
    consumeDragClick: (pillId?: string) => {
      const s = suppressClickIdRef.current;
      suppressClickIdRef.current = null;
      return s !== null && (!pillId || s === pillId);
    },
    getPillDragProps,
    primaryDropProps: makeDropZone('primary', moreIds),
    moreGroupDropProps: makeDropZone('more', primaryIds),
    moreDropProps: makeDropZone<HTMLButtonElement>('more'),
    dropOnTarget,
    moveBetweenGroups: moveToGroup,
    reorder,
    addCustomWorkspace: (input: {
      label: string;
      baseWorkspace: BaseWorkspaceId;
      group: RailGroupTarget;
      pageId?: string | null;
      iconId?: string | null;
      colorId?: string | null;
    }) => {
      const { config: next, created } = addCustomWorkspaceToToolkit(
        config,
        primaryIds,
        moreIds,
        input,
      );
      if (!created) return null;
      update(next);
      setSelectedCustomId(created.id);
      setActiveTab(created.baseWorkspace);
      return created;
    },
    updateCustomWorkspace: (
      customId: string,
      patch: {
        label?: string;
        iconId?: string | null;
        colorId?: string | null;
        pageId?: string | null;
      },
    ) => {
      const next = updateCustomWorkspaceInToolkit(config, customId, patch);
      update(next);
      return next.customWorkspaces.find((cw) => cw.id === customId) ?? null;
    },
    replaceConfig: update,
    removeCustomWorkspace: (customId: string) => {
      if (selectedCustomId === customId) setSelectedCustomId(null);
      update(removeCustomWorkspaceFromToolkit(config, primaryIds, moreIds, customId));
    },
    reset: () => (setSelectedCustomId(null), update(emptyRailToolkitConfig())),
  };
}
