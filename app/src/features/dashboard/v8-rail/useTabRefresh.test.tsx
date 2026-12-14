import { useRef } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { QueryClient } from '@tanstack/react-query';
import {
  REQUEST_TAB_REFRESH_EVENT,
  WORKSPACE_TAB_REFRESH_EVENT,
  usePullToRefresh,
  useTabRefreshRunner,
} from './useTabRefresh';

function RefreshHarness({
  workspaceRefresh,
  invalidateQueries,
}: {
  workspaceRefresh: () => Promise<void>;
  invalidateQueries: () => Promise<void>;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const queryClient = { invalidateQueries } as unknown as QueryClient;
  const { refreshing, runRefresh } = useTabRefreshRunner({
    activeTab: 'home',
    queryClient,
    workspaceRefresh,
  });
  const { pullDistance, pullState } = usePullToRefresh({
    scrollerRef,
    disabled: false,
    refreshing,
    onRefresh: runRefresh,
  });
  return (
    <div ref={scrollerRef} data-testid="scroller">
      <div data-testid="pull-state">{pullState}</div>
      <div data-testid="pull-distance">{pullDistance}</div>
      <div data-testid="refreshing">{String(refreshing)}</div>
    </div>
  );
}

describe('useTabRefreshRunner and usePullToRefresh', () => {
  it('runs workspaceRefresh, invalidates active queries, and dispatches tab refresh on request event', async () => {
    const workspaceRefresh = vi.fn(async () => undefined);
    const invalidateQueries = vi.fn(async () => undefined);
    const onTabRefresh = vi.fn();
    window.addEventListener(WORKSPACE_TAB_REFRESH_EVENT, onTabRefresh);

    render(
      <RefreshHarness workspaceRefresh={workspaceRefresh} invalidateQueries={invalidateQueries} />,
    );

    act(() => {
      window.dispatchEvent(new CustomEvent(REQUEST_TAB_REFRESH_EVENT));
    });

    await waitFor(() => {
      expect(workspaceRefresh).toHaveBeenCalledTimes(1);
      expect(invalidateQueries).toHaveBeenCalledWith({ refetchType: 'active' });
      expect(onTabRefresh).toHaveBeenCalledTimes(1);
    });

    window.removeEventListener(WORKSPACE_TAB_REFRESH_EVENT, onTabRefresh);
  });

  it('triggers refresh when pulling past threshold at the top of the scroller', async () => {
    const workspaceRefresh = vi.fn(async () => undefined);
    const invalidateQueries = vi.fn(async () => undefined);

    render(
      <RefreshHarness workspaceRefresh={workspaceRefresh} invalidateQueries={invalidateQueries} />,
    );

    const scroller = screen.getByTestId('scroller');
    Object.defineProperty(scroller, 'scrollTop', { value: 0, configurable: true });

    fireEvent.touchStart(scroller, { touches: [{ clientY: 0 }] });
    fireEvent.touchMove(scroller, { touches: [{ clientY: 160 }] });
    expect(screen.getByTestId('pull-state')).toHaveTextContent('armed');

    fireEvent.touchEnd(scroller);

    await waitFor(() => {
      expect(workspaceRefresh).toHaveBeenCalledTimes(1);
      expect(invalidateQueries).toHaveBeenCalledTimes(1);
    });
  });
});
