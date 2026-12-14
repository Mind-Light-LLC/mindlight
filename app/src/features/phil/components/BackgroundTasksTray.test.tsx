import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhilAgentTask } from '@api';

vi.mock('@lib/realtime', () => ({
  openRealtimeChannel: () => null,
  closeRealtimeChannel: () => undefined,
}));

import {
  BackgroundStatusStack,
  BackgroundTasksTray,
  TRAY_ROWS_MAX,
  trayTasks,
  type ServerTaskTray,
} from './BackgroundTasksTray';

function task(over: Partial<PhilAgentTask> = {}): PhilAgentTask {
  const now = new Date().toISOString();
  return {
    id: 't-1',
    threadId: null,
    title: 'Draft three grant reports',
    kind: 'grant_reports',
    status: 'running',
    stepsTotal: 4,
    stepsDone: 1,
    etaSeconds: null,
    notifyChannels: ['inbox'],
    resultSummary: null,
    needsReviewCount: 0,
    stopRequestedAt: null,
    startedAt: now,
    finishedAt: null,
    createdAt: now,
    updatedAt: now,
    ...over,
  };
}

function tray(rows: PhilAgentTask[]): ServerTaskTray {
  return { rows, dismiss: vi.fn() };
}

describe('trayTasks', () => {
  it('keeps running tasks and finished ones for a day unless dismissed', () => {
    const now = new Date('2026-12-09T18:00:00.000Z');
    const old = task({ id: 'old', status: 'done', finishedAt: '2026-12-08T17:00:00.000Z' });
    const fresh = task({ id: 'new', status: 'stopped', finishedAt: '2026-12-09T17:00:00.000Z' });
    const running = task({ id: 'run', updatedAt: '2026-11-01T00:00:00.000Z' });
    const unreadable = task({
      id: 'odd',
      status: 'failed',
      finishedAt: 'never',
      updatedAt: 'never',
    });
    expect(trayTasks([old, fresh, running, unreadable], [], now).map((t) => t.id)).toEqual([
      'new',
      'run',
      'odd',
    ]);
    expect(trayTasks([fresh, running], ['new', 'run'], now).map((t) => t.id)).toEqual(['run']);
  });
});

describe('BackgroundTasksTray', () => {
  it('renders nothing with no rows', () => {
    const { container } = render(<BackgroundTasksTray tray={tray([])} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows a ring for running work and opens the task without dismissing it', () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    const t = tray([task()]);
    render(<BackgroundTasksTray tray={t} />);
    const row = screen.getByRole('listitem');
    expect(row).toHaveAttribute('data-task-status', 'running');
    expect(row).toHaveTextContent('1 of 4 steps');
    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    expect(assign).toHaveBeenCalledWith('/dashboard?task=t-1');
    expect(t.dismiss).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('opens and dismisses finished work, and counts the overflow', () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    const rows = [
      task({ id: 'd', title: 'Done one', status: 'done', stepsDone: 4 }),
      task({ id: 'f', title: 'Failed one', status: 'failed' }),
      ...['a', 'b'].map((id) => task({ id, title: `Task ${id}` })),
    ];
    const t = tray(rows);
    render(<BackgroundTasksTray tray={t} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(TRAY_ROWS_MAX);
    expect(screen.getByText('1 more running or finished')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Open task' })[0]!);
    expect(t.dismiss).toHaveBeenCalledWith('d');
    expect(assign).toHaveBeenCalledWith('/dashboard?task=d');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss Failed one' }));
    expect(t.dismiss).toHaveBeenCalledWith('f');
    vi.unstubAllGlobals();
  });
});

describe('BackgroundStatusStack', () => {
  it('renders nothing with no in-tab runs and no server tasks', () => {
    const { container } = render(<BackgroundStatusStack inTab={<span>in tab</span>} />);
    expect(container).toBeEmptyDOMElement();
  });
});
