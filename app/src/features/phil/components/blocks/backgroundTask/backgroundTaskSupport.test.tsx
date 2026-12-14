import { act, render, renderHook, screen, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhilV3BackgroundTaskBlock } from '@/types/philV3Envelope';

const startMock = vi.hoisted(() => vi.fn());
vi.mock('@api/domains/agentTaskStart', () => ({ startAgentTask: startMock }));

import { proposalKey } from './backgroundTaskModel';
import {
  WithFollowPath,
  readStartedTask,
  rememberStartedTask,
  useBackgroundTaskStart,
} from './backgroundTaskSupport';

const BLOCK: PhilV3BackgroundTaskBlock = {
  kind: 'background_task',
  title: 'Clean the donor list',
  taskKind: 'donor_cleanup',
  steps: ['Find duplicates'],
  estimatedMinutes: 0,
  notifyChannels: ['inbox'],
};

describe('backgroundTaskSupport', () => {
  beforeEach(() => {
    window.localStorage.clear();
    startMock.mockReset();
  });

  it('remembers which proposal became which task, newest 50 kept', () => {
    for (let i = 0; i < 55; i += 1) rememberStartedTask(`k${i}`, `t${i}`);
    expect(readStartedTask('k0')).toBeNull();
    expect(readStartedTask('k54')).toBe('t54');
    window.localStorage.setItem('ml-agent-task-starts', '{not json');
    expect(readStartedTask('k54')).toBeNull();
    window.localStorage.setItem('ml-agent-task-starts', '["a"]');
    expect(readStartedTask('0')).toBeNull();
  });

  it('follows a path with a page load outside a router', () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    render(
      <WithFollowPath>
        {(follow) => (
          <button type="button" onClick={() => follow('/dashboard?task=t-1')}>
            go
          </button>
        )}
      </WithFollowPath>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'go' }));
    expect(assign).toHaveBeenCalledWith('/dashboard?task=t-1');
    vi.unstubAllGlobals();
  });

  it('starts once, with a whole minute floor, and keeps the task id', async () => {
    startMock.mockResolvedValue({ taskId: 't-7', error: null });
    const { result } = renderHook(() => useBackgroundTaskStart(BLOCK, 'np-1'));
    await act(async () => {
      await result.current.start(['email']);
    });
    expect(startMock).toHaveBeenCalledWith(
      expect.objectContaining({
        estimatedMinutes: 1,
        notify: ['inbox', 'email'],
        instructions: '',
      }),
    );
    expect(result.current.taskId).toBe('t-7');
    expect(readStartedTask(proposalKey(BLOCK))).toBe('t-7');
    await act(async () => {
      await result.current.start([]);
    });
    expect(startMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the error and no task when the start is refused', async () => {
    startMock.mockResolvedValue({ taskId: null, error: 'Nothing was started.' });
    const { result } = renderHook(() => useBackgroundTaskStart(BLOCK, 'np-1'));
    await act(async () => {
      await result.current.start([]);
    });
    expect(result.current.taskId).toBeNull();
    expect(result.current.error).toBe('Nothing was started.');
    expect(result.current.starting).toBe(false);
  });

  it('shows a task the block already carries without starting', () => {
    const { result } = renderHook(() =>
      useBackgroundTaskStart({ ...BLOCK, taskId: 't-9' }, 'np-1'),
    );
    expect(result.current.taskId).toBe('t-9');
  });
});
