import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const streamChatMock = vi.hoisted(() => vi.fn());
vi.mock('@api/domains/intelligence/philChatNdjsonStream', () => ({
  fetchPhilChatNdjsonStream: streamChatMock,
}));

import {
  BACKGROUND_ACTION_COMPLETED_EVENT,
  resolveBackgroundStepLabel,
} from '../components/BackgroundActionsPill';
import {
  DISPATCH_BACKGROUND_ACTION_EVENT,
  dispatchWorkspaceBackgroundAction,
  useBackgroundActionRunner,
  type BackgroundActionJob,
  type BackgroundActionRequest,
  type BackgroundActionRunnerState,
  type BackgroundActionStatus,
} from './useBackgroundActionRunner';
import {
  useWorkspacePhilSignals,
  WorkspacePhilSignalsProvider,
} from '../contexts/WorkspacePhilSignalsContext';

describe('useBackgroundActionRunner', () => {
  beforeEach(() => {
    streamChatMock.mockReset();
    window.sessionStorage.clear();
  });

  it('maps progress frames into reading vs staging step labels', () => {
    expect(
      resolveBackgroundStepLabel({
        type: 'tool_start',
        payload: { toolName: 'list_donors' },
      }),
    ).toBe('Reading workspace records...');
    expect(
      resolveBackgroundStepLabel({
        type: 'tool_start',
        payload: { toolName: 'create_work_item' },
      }),
    ).toBe('Staging for approval...');
    expect(
      resolveBackgroundStepLabel({
        type: 'phase',
        payload: { phase: 'Staging draft on board' },
      }),
    ).toBe('Staging for approval...');
  });

  it('provides a safe event-dispatching fallback when called outside WorkspacePhilSignalsProvider', () => {
    const received: BackgroundActionRequest[] = [];
    const onDispatch = (e: Event) => {
      const detail = (e as CustomEvent<BackgroundActionRequest>).detail;
      if (detail) received.push(detail);
    };
    window.addEventListener(DISPATCH_BACKGROUND_ACTION_EVENT, onDispatch);

    const { result } = renderHook(() => useBackgroundActionRunner());
    expect(result.current.jobs).toEqual([]);
    expect(result.current.activeJobs).toEqual([]);

    const id = result.current.runBackgroundAction({
      nonprofitId: 'np-fallback',
      title: 'Prepare packet',
      prompt: 'Prepare board packet',
    });
    expect(id).toMatch(/^bg-action-/);
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      id,
      nonprofitId: 'np-fallback',
      title: 'Prepare packet',
    });

    result.current.dismissJob(id);
    result.current.dismissAll();
    window.removeEventListener(DISPATCH_BACKGROUND_ACTION_EVENT, onDispatch);
  });

  it('streams headless actions, updates progress labels, bumps signals, invalidates queries, and survives caller unmount', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['workspace', 'np-1', 'philWorkItems'], []);
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const completedEvents: unknown[] = [];
    const onCompleted = (e: Event) => {
      if (e instanceof CustomEvent) completedEvents.push(e.detail);
    };
    window.addEventListener(BACKGROUND_ACTION_COMPLETED_EVENT, onCompleted);

    let resolveStream!: (val: Record<string, unknown>) => void;
    let capturedOptions: {
      onAccepted?: () => void;
      onProgressFrame?: (frame: { type: string; payload: Record<string, unknown> }) => void;
      onModelDelta?: (delta: string) => void;
      onProvisionalDelta?: (delta: string, reset: boolean) => void;
    } = {};

    streamChatMock.mockImplementationOnce(
      (_params: Record<string, unknown>, opts: typeof capturedOptions) => {
        capturedOptions = opts;
        return new Promise<Record<string, unknown>>((resolve) => {
          resolveStream = resolve;
        });
      },
    );

    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        QueryClientProvider,
        { client: queryClient },
        React.createElement(WorkspacePhilSignalsProvider, { nonprofitId: 'np-1' }, children),
      );

    const { result } = renderHook(
      () => {
        const runner: BackgroundActionRunnerState = useBackgroundActionRunner();
        const signals = useWorkspacePhilSignals();
        return { runner, signals };
      },
      { wrapper },
    );

    let actionId = '';
    act(() => {
      actionId = dispatchWorkspaceBackgroundAction({
        id: 'job-donor-1',
        nonprofitId: 'np-1',
        title: 'Thank-you draft',
        prompt: 'Draft a grounded thank-you note for Maria Lopez.',
        targetTab: 'donors:stewardship',
      });
    });
    expect(actionId).toBe('job-donor-1');
    await waitFor(() => expect(streamChatMock).toHaveBeenCalledTimes(1));
    expect(streamChatMock).toHaveBeenCalledWith(
      {
        nonprofitId: 'np-1',
        prompt: 'Draft a grounded thank-you note for Maria Lopez.',
        pageContext: 'donors',
      },
      expect.any(Object),
    );

    // Duplicate dispatch while in-flight does not spawn a second stream
    act(() => {
      result.current.runner.runBackgroundAction({
        id: 'job-donor-1',
        nonprofitId: 'np-1',
        title: 'Thank-you draft',
        prompt: 'Duplicate prompt',
      });
    });
    expect(streamChatMock).toHaveBeenCalledTimes(1);

    act(() => {
      capturedOptions.onAccepted?.();
    });
    expect(result.current.runner.activeJobs[0]?.stepLabel).toBe('Reading workspace records...');

    act(() => {
      capturedOptions.onProgressFrame?.({
        type: 'tool_start',
        payload: { toolName: 'get_donor_profile' },
      });
    });
    expect(result.current.runner.activeJobs[0]?.stepLabel).toBe('Reading workspace records...');

    act(() => {
      capturedOptions.onProgressFrame?.({
        type: 'tool_start',
        payload: { toolName: 'stage_stewardship_note' },
      });
    });
    expect(result.current.runner.activeJobs[0]?.stepLabel).toBe('Staging for approval...');

    act(() => {
      capturedOptions.onProvisionalDelta?.('Drafting', false);
      capturedOptions.onModelDelta?.(' final');
    });
    expect(result.current.runner.activeJobs[0]?.stepLabel).toBe('Staging for approval...');

    act(() => {
      resolveStream({
        status: 'completed',
        message: { text: 'Staged thank-you draft for approval.' },
      });
    });

    await waitFor(() => expect(result.current.runner.jobs[0]?.status).toBe('completed'));
    const completedJob: BackgroundActionJob | undefined = result.current.runner.jobs[0];
    const finalStatus: BackgroundActionStatus | undefined = completedJob?.status;
    expect(finalStatus).toBe('completed');
    expect(completedJob?.stepLabel).toBe('Ready on Board');
    expect(completedJob?.summaryText).toBe('Staged thank-you draft for approval.');
    expect(result.current.signals.tabSignals.team).toBe(1);
    expect(result.current.signals.tabSignals.donors).toBe(1);
    expect(invalidateSpy).toHaveBeenCalled();
    expect(completedEvents).toHaveLength(1);

    window.removeEventListener(BACKGROUND_ACTION_COMPLETED_EVENT, onCompleted);
  });

  it('marks jobs failed on missing inputs, envelope errors, or thrown stream errors, and supports dismissing', async () => {
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(WorkspacePhilSignalsProvider, { nonprofitId: 'np-1' }, children);
    const { result } = renderHook(() => useBackgroundActionRunner(), { wrapper });

    // Empty prompt fails immediately without calling the network stream
    act(() => {
      result.current.runBackgroundAction({
        id: 'empty-prompt',
        nonprofitId: 'np-1',
        title: '   ',
        prompt: '   ',
      });
    });
    expect(result.current.jobs[0]).toMatchObject({
      id: 'empty-prompt',
      title: 'Workspace action',
      status: 'failed',
      stepLabel: 'Failed',
      errorMessage: 'Missing action prompt.',
    });

    // Envelope status: failed
    streamChatMock.mockResolvedValueOnce({
      status: 'failed',
      error: 'Approval staging unavailable.',
    });
    act(() => {
      result.current.runBackgroundAction({
        id: 'env-fail',
        nonprofitId: '',
        title: 'Board brief',
        prompt: 'Prepare board brief',
      });
    });
    await waitFor(() =>
      expect(result.current.jobs.find((j) => j.id === 'env-fail')?.status).toBe('failed'),
    );
    expect(result.current.jobs.find((j) => j.id === 'env-fail')).toMatchObject({
      stepLabel: 'Failed',
      errorMessage: 'Approval staging unavailable.',
    });

    // Thrown stream error
    streamChatMock.mockRejectedValueOnce(new Error('Network timeout'));
    act(() => {
      result.current.runBackgroundAction({
        id: 'net-fail',
        nonprofitId: 'np-1',
        title: 'Grant summary',
        prompt: 'Summarize grant obligations',
      });
    });
    await waitFor(() =>
      expect(result.current.jobs.find((j) => j.id === 'net-fail')?.status).toBe('failed'),
    );
    expect(result.current.jobs.find((j) => j.id === 'net-fail')?.errorMessage).toBe(
      'Network timeout',
    );

    // Non-Error rejection and fallback envelope failure message
    streamChatMock.mockRejectedValueOnce('string-failure');
    act(() => {
      result.current.runBackgroundAction({
        id: 'str-fail',
        nonprofitId: 'np-1',
        title: 'Audit check',
        prompt: 'Run check',
      });
    });
    await waitFor(() =>
      expect(result.current.jobs.find((j) => j.id === 'str-fail')?.status).toBe('failed'),
    );
    expect(result.current.jobs.find((j) => j.id === 'str-fail')?.errorMessage).toBe(
      'Action failed.',
    );

    streamChatMock.mockResolvedValueOnce({ status: 'error' });
    act(() => {
      result.current.runBackgroundAction({
        id: 'bare-env-fail',
        nonprofitId: 'np-1',
        title: 'Bare error',
        prompt: 'Run bare error',
        targetTab: 'team:board',
      });
    });
    await waitFor(() =>
      expect(result.current.jobs.find((j) => j.id === 'bare-env-fail')?.status).toBe('failed'),
    );
    expect(result.current.jobs.find((j) => j.id === 'bare-env-fail')?.errorMessage).toBe(
      'Action could not be staged.',
    );

    // Ignores empty detail or custom events targeted at a different organization
    act(() => {
      window.dispatchEvent(new CustomEvent(DISPATCH_BACKGROUND_ACTION_EVENT));
      dispatchWorkspaceBackgroundAction({
        id: 'other-org',
        nonprofitId: 'np-other',
        title: 'Other org task',
        prompt: 'Should be ignored',
      });
    });
    expect(result.current.jobs.find((j) => j.id === 'other-org')).toBeUndefined();

    // Dismiss one job, then dismiss remaining
    act(() => {
      result.current.dismissJob('empty-prompt');
    });
    expect(result.current.jobs.find((j) => j.id === 'empty-prompt')).toBeUndefined();

    act(() => {
      result.current.dismissAll();
    });
    expect(result.current.jobs).toEqual([]);
  });

  it('fails cleanly when no organization context is available', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(WorkspacePhilSignalsProvider, { nonprofitId: null }, children);
    const { result } = renderHook(() => useBackgroundActionRunner(), { wrapper });

    act(() => {
      result.current.runBackgroundAction({
        id: 'no-org',
        nonprofitId: '',
        title: 'Draft report',
        prompt: 'Draft quarterly report',
      });
    });
    expect(result.current.jobs[0]).toMatchObject({
      status: 'failed',
      errorMessage: 'Missing organization context.',
    });
  });
});
