import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { QueryClient } from '@tanstack/react-query';

export const REQUEST_TAB_REFRESH_EVENT = 'ml-request-tab-refresh';
export const WORKSPACE_TAB_REFRESH_EVENT = 'ml-workspace-tab-refresh';
export const WORKSPACE_TAB_REFRESH_STATE_EVENT = 'ml-workspace-tab-refresh-state';

export type PullRefreshState = 'idle' | 'pulling' | 'armed' | 'refreshing';

const PULL_THRESHOLD_PX = 56;
const MAX_PULL_PX = 88;
const WHEEL_IDLE_RESET_MS = 240;

export function useTabRefreshRunner(args: {
  activeTab: string;
  queryClient: QueryClient | null;
  workspaceRefresh?: (() => Promise<void> | void) | null;
}) {
  const { activeTab, queryClient, workspaceRefresh } = args;
  const [refreshing, setRefreshing] = useState(false);
  const inFlightRef = useRef(false);

  const runRefresh = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setRefreshing(true);
    window.dispatchEvent(
      new CustomEvent(WORKSPACE_TAB_REFRESH_STATE_EVENT, { detail: { refreshing: true } }),
    );
    try {
      window.dispatchEvent(
        new CustomEvent(WORKSPACE_TAB_REFRESH_EVENT, { detail: { tab: activeTab } }),
      );
      await Promise.allSettled([
        Promise.resolve(workspaceRefresh?.()),
        queryClient ? queryClient.invalidateQueries({ refetchType: 'active' }) : Promise.resolve(),
      ]);
    } finally {
      inFlightRef.current = false;
      setRefreshing(false);
      window.dispatchEvent(
        new CustomEvent(WORKSPACE_TAB_REFRESH_STATE_EVENT, { detail: { refreshing: false } }),
      );
    }
  }, [activeTab, queryClient, workspaceRefresh]);

  useEffect(() => {
    const onRequest = () => void runRefresh();
    window.addEventListener(REQUEST_TAB_REFRESH_EVENT, onRequest);
    return () => window.removeEventListener(REQUEST_TAB_REFRESH_EVENT, onRequest);
  }, [runRefresh]);

  return { refreshing, runRefresh };
}

export function usePullToRefresh(args: {
  scrollerRef: RefObject<HTMLDivElement | null>;
  disabled: boolean;
  refreshing: boolean;
  onRefresh: () => Promise<void> | void;
}): { pullDistance: number; pullState: PullRefreshState } {
  const { scrollerRef, disabled, refreshing, onRefresh } = args;
  const [pullDistance, setPullDistance] = useState(0);
  const pullDistanceRef = useRef(0);
  const touchStartYRef = useRef<number | null>(null);
  const wheelDecayTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);

  const setPull = useCallback((next: number) => {
    pullDistanceRef.current = next;
    setPullDistance(next);
  }, []);

  useEffect(() => {
    if (disabled) {
      setPull(0);
      return undefined;
    }
    const el = scrollerRef.current;
    if (!el) return undefined;

    const clearTimers = () => {
      if (wheelDecayTimerRef.current !== null) {
        window.clearTimeout(wheelDecayTimerRef.current);
        wheelDecayTimerRef.current = null;
      }
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (refreshing || el.scrollTop > 0 || e.touches.length !== 1) return;
      touchStartYRef.current = e.touches[0].clientY;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (refreshing || touchStartYRef.current === null || e.touches.length !== 1) return;
      if (el.scrollTop > 0) {
        touchStartYRef.current = null;
        setPull(0);
        return;
      }
      const delta = e.touches[0].clientY - touchStartYRef.current;
      if (delta <= 0) {
        setPull(0);
        return;
      }
      setPull(Math.min(MAX_PULL_PX, Math.round(delta * 0.45)));
    };

    const onTouchEnd = () => {
      if (touchStartYRef.current === null) return;
      touchStartYRef.current = null;
      if (pullDistanceRef.current >= PULL_THRESHOLD_PX && !refreshing) {
        setPull(PULL_THRESHOLD_PX);
        void onRefresh();
      } else {
        setPull(0);
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (refreshing) return;
      if (el.scrollTop > 0 || e.deltaY >= 0) {
        if (pullDistanceRef.current > 0 && e.deltaY > 0) {
          clearTimers();
          setPull(0);
        }
        return;
      }
      const next = Math.min(MAX_PULL_PX, pullDistanceRef.current + Math.min(24, -e.deltaY * 0.35));
      setPull(next);

      if (next >= PULL_THRESHOLD_PX && holdTimerRef.current === null) {
        holdTimerRef.current = window.setTimeout(() => {
          holdTimerRef.current = null;
          if (pullDistanceRef.current >= PULL_THRESHOLD_PX && !refreshing) {
            void onRefresh();
          }
        }, 180);
      }

      if (wheelDecayTimerRef.current !== null) window.clearTimeout(wheelDecayTimerRef.current);
      wheelDecayTimerRef.current = window.setTimeout(() => {
        wheelDecayTimerRef.current = null;
        if (!refreshing) setPull(0);
      }, WHEEL_IDLE_RESET_MS);
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);
    el.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      clearTimers();
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('wheel', onWheel);
    };
  }, [disabled, onRefresh, refreshing, scrollerRef, setPull]);

  useEffect(() => {
    if (!refreshing && pullDistanceRef.current > 0 && touchStartYRef.current === null) {
      setPull(0);
    }
  }, [refreshing, setPull]);

  const pullState: PullRefreshState = refreshing
    ? 'refreshing'
    : pullDistance >= PULL_THRESHOLD_PX
      ? 'armed'
      : pullDistance > 4
        ? 'pulling'
        : 'idle';

  return { pullDistance: refreshing ? Math.max(pullDistance, 44) : pullDistance, pullState };
}
