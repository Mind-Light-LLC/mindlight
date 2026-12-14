import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const streamChatMock = vi.hoisted(() => vi.fn());
vi.mock('@api/domains/intelligence/philChatNdjsonStream', () => ({
  fetchPhilChatNdjsonStream: streamChatMock,
}));

import { useBackgroundActionRunner } from '../hooks/useBackgroundActionRunner';
import {
  useWorkspacePhilSignals,
  WorkspacePhilSignalsProvider,
} from './WorkspacePhilSignalsContext';

describe('WorkspacePhilSignalsContext', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    streamChatMock.mockReset();
  });

  it('returns no-op defaults when useWorkspacePhilSignals is called outside the provider', () => {
    const { result } = renderHook(() => useWorkspacePhilSignals());
    expect(result.current.tabSignals).toEqual({});
    act(() => {
      result.current.bumpTabSignal('team', 2);
      result.current.clearTabSignal('team');
      result.current.clearAll();
    });
    expect(result.current.tabSignals).toEqual({});
  });

  it('persists, reloads across org switches, clears individual tabs, and clears all signals', () => {
    window.sessionStorage.setItem('mindlight_phil_tab_signals_np-a', JSON.stringify({ grants: 2 }));
    window.sessionStorage.setItem('mindlight_phil_tab_signals_np-bad', '{invalid-json');

    let currentOrg: string | null = 'np-a';
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <WorkspacePhilSignalsProvider nonprofitId={currentOrg}>
        {children}
      </WorkspacePhilSignalsProvider>
    );

    const { result, rerender } = renderHook(() => useWorkspacePhilSignals(), { wrapper });
    expect(result.current.tabSignals).toEqual({ grants: 2 });

    act(() => {
      result.current.bumpTabSignal('donors', 3);
    });
    expect(result.current.tabSignals).toEqual({ grants: 2, donors: 3 });

    // Clearing an untouched tab returns same state
    act(() => {
      result.current.clearTabSignal('events');
    });
    expect(result.current.tabSignals).toEqual({ grants: 2, donors: 3 });

    act(() => {
      result.current.clearTabSignal('grants');
    });
    expect(result.current.tabSignals).toEqual({ grants: 0, donors: 3 });

    // Switch to corrupted storage org falls back safely to {}
    currentOrg = 'np-bad';
    rerender();
    expect(result.current.tabSignals).toEqual({});

    // Switch to null org and verify safe no-storage behavior
    currentOrg = null;
    rerender();
    expect(result.current.tabSignals).toEqual({});
    act(() => {
      result.current.bumpTabSignal('team');
      result.current.clearAll();
    });
    expect(result.current.tabSignals).toEqual({});

    // Switch back to np-a and clearAll removes sessionStorage key
    currentOrg = 'np-a';
    rerender();
    expect(result.current.tabSignals).toEqual({ grants: 0, donors: 3 });

    act(() => {
      result.current.clearAll();
    });
    expect(result.current.tabSignals).toEqual({});
    expect(window.sessionStorage.getItem('mindlight_phil_tab_signals_np-a')).toBeNull();
  });

  it('hosts the headless background action store and resets jobs when switching organizations', async () => {
    streamChatMock.mockResolvedValueOnce({
      status: 'completed',
      message: { text: 'Staged.' },
    });

    let currentOrg = 'np-1';
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <WorkspacePhilSignalsProvider nonprofitId={currentOrg}>
        {children}
      </WorkspacePhilSignalsProvider>
    );

    const { result, rerender } = renderHook(
      () => ({
        signals: useWorkspacePhilSignals(),
        runner: useBackgroundActionRunner(),
      }),
      { wrapper },
    );

    act(() => {
      result.current.runner.runBackgroundAction({
        id: 'ctx-job-1',
        nonprofitId: 'np-1',
        title: 'Stage task',
        prompt: 'Stage governance task',
      });
    });

    await waitFor(() => expect(result.current.signals.tabSignals.team).toBe(1));
    expect(result.current.runner.jobs).toHaveLength(1);

    currentOrg = 'np-2';
    rerender();
    expect(result.current.runner.jobs).toEqual([]);
  });
});
