// @vitest-environment jsdom
import { useState } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LamExecutionReceiptV2 } from '../lam/executor/taskActionRunnerDeps';
import type { PhilMessage } from '../types';

const flagMocks = vi.hoisted(() => ({
  autoSafeEnabled: false,
}));

vi.mock('../constants/philLamFlags', () => ({
  isPhilLamExecuteAutoSafeEnabled: () => flagMocks.autoSafeEnabled,
}));

import { usePhilLamAutoExecute } from './usePhilLamAutoExecute';

function makeReceipt(mode: LamExecutionReceiptV2['mode']): LamExecutionReceiptV2 {
  return {
    v: 2,
    dryRun: false,
    mode,
    startedAt: '2026-12-01T00:00:00.000Z',
    finishedAt: '2026-12-01T00:00:00.001Z',
    steps: [{ stepIndex: 0, actionKind: 'navigate', target: 'grants', status: 'ok' }],
  };
}

type Runner = (
  taskActions: unknown[],
  assistantRunId: string | null,
  taskStateId: string | null,
) => Promise<LamExecutionReceiptV2 | null>;

function useAutoExecuteTestHarness(params: {
  initialMessages: PhilMessage[];
  runAutoSafeOnly: Runner;
  runNavigateOnly: Runner;
}) {
  const [messages, setMessages] = useState<PhilMessage[]>(params.initialMessages);
  usePhilLamAutoExecute({
    messages,
    setMessages,
    runAutoSafeOnly: params.runAutoSafeOnly,
    runNavigateOnly: params.runNavigateOnly,
  });
  return messages;
}

describe('usePhilLamAutoExecute', () => {
  beforeEach(() => {
    flagMocks.autoSafeEnabled = false;
  });

  it('runs navigate_only once for an unexecuted assistant turn and stamps lamExecution', async () => {
    const receipt = makeReceipt('navigate_only');
    const runAutoSafeOnly = vi.fn<Runner>().mockResolvedValue(null);
    const runNavigateOnly = vi.fn<Runner>().mockResolvedValue(receipt);

    const { result } = renderHook(() =>
      useAutoExecuteTestHarness({
        initialMessages: [
          {
            role: 'assistant',
            assistantRunId: 'run-1',
            taskStateId: 'task-1',
            content: 'Taking you to Grants.',
            taskActions: [{ actionKind: 'navigate', target: 'grants' }],
          },
        ],
        runAutoSafeOnly,
        runNavigateOnly,
      }),
    );

    await waitFor(() => {
      expect(runNavigateOnly).toHaveBeenCalledTimes(1);
    });
    expect(runNavigateOnly).toHaveBeenCalledWith(
      [{ actionKind: 'navigate', target: 'grants' }],
      'run-1',
      'task-1',
    );
    expect(runAutoSafeOnly).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(result.current[0]?.lamExecution).toEqual(receipt);
    });
  });

  it('uses runAutoSafeOnly when auto-safe execution flag is enabled', async () => {
    flagMocks.autoSafeEnabled = true;
    const receipt = makeReceipt('auto_safe_only');
    const runAutoSafeOnly = vi.fn<Runner>().mockResolvedValue(receipt);
    const runNavigateOnly = vi.fn<Runner>().mockResolvedValue(null);

    renderHook(() =>
      useAutoExecuteTestHarness({
        initialMessages: [
          {
            role: 'assistant',
            assistantRunId: 'run-auto-1',
            content: 'Checking context and opening Grants.',
            taskActions: [{ actionKind: 'navigate', target: 'grants' }],
          },
        ],
        runAutoSafeOnly,
        runNavigateOnly,
      }),
    );

    await waitFor(() => {
      expect(runAutoSafeOnly).toHaveBeenCalledTimes(1);
    });
    expect(runNavigateOnly).not.toHaveBeenCalled();
  });

  it('skips execution and records runId when lamExecution was already stamped by live voice', () => {
    const preStampedReceipt = makeReceipt('auto_safe_only');
    const runAutoSafeOnly = vi.fn<Runner>().mockResolvedValue(makeReceipt('auto_safe_only'));
    const runNavigateOnly = vi.fn<Runner>().mockResolvedValue(makeReceipt('navigate_only'));

    const { rerender } = renderHook(() =>
      useAutoExecuteTestHarness({
        initialMessages: [
          {
            role: 'assistant',
            assistantRunId: 'voice-turn-42',
            voiceTurnId: 'voice-turn-42',
            content: 'Opened Grants for you.',
            taskActions: [{ actionKind: 'navigate', target: 'grants' }],
            lamExecution: preStampedReceipt,
          },
        ],
        runAutoSafeOnly,
        runNavigateOnly,
      }),
    );

    rerender();

    expect(runAutoSafeOnly).not.toHaveBeenCalled();
    expect(runNavigateOnly).not.toHaveBeenCalled();
  });
});
