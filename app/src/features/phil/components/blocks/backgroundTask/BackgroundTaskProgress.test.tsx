import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhilAgentTask } from '@api';
import { BackgroundTaskProgress } from './BackgroundTaskProgress';

function task(over: Partial<PhilAgentTask> = {}): PhilAgentTask {
  return {
    id: 't-1',
    threadId: null,
    title: 'Clean the donor list',
    kind: 'donor_cleanup',
    status: 'running',
    stepsTotal: 2,
    stepsDone: 0,
    etaSeconds: null,
    notifyChannels: ['inbox', 'email'],
    resultSummary: null,
    needsReviewCount: 0,
    stopRequestedAt: null,
    startedAt: null,
    finishedAt: null,
    createdAt: '2026-12-09T18:00:00.000Z',
    updatedAt: '2026-12-09T18:00:00.000Z',
    ...over,
  };
}

function renderProgress(value: PhilAgentTask | null, onStop = vi.fn(async () => null)) {
  const follow = vi.fn();
  render(
    <BackgroundTaskProgress
      taskId="t-1"
      title="Clean the donor list"
      labels={['Find duplicates', 'Queue merges']}
      estimatedMinutes={null}
      task={value}
      onStop={onStop}
      follow={follow}
    />,
  );
  return { follow, onStop };
}

describe('BackgroundTaskProgress', () => {
  it('shows Starting until the row can be read', () => {
    renderProgress(null);
    const card = screen.getByTestId('phil-block-background-task');
    expect(card).toHaveAttribute('data-state', 'starting');
    expect(card).toHaveTextContent('Starting');
    expect(screen.queryByTestId('phil-block-background-task-stop')).toBeNull();
  });

  it('says a queued task is waiting and lets the person stop it', () => {
    renderProgress(task({ status: 'queued' }));
    expect(screen.getByTestId('phil-block-background-task-status')).toHaveTextContent('Queued');
    expect(screen.getByTestId('phil-block-background-task-left')).toHaveTextContent(
      'Waiting to start',
    );
    expect(screen.getByTestId('phil-block-background-task-stop')).toBeInTheDocument();
  });

  it('reports a stop that did not go through', async () => {
    const onStop = vi.fn(async () => 'Phil could not ask the task to stop.');
    renderProgress(task(), onStop);
    fireEvent.click(screen.getByTestId('phil-block-background-task-stop'));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not ask the task to stop');
    expect(screen.getByTestId('phil-block-background-task-stop')).toHaveTextContent('Stop');
  });

  it('offers Open task for a task that did not finish', () => {
    const { follow } = renderProgress(
      task({ status: 'failed', stepsDone: 1, resultSummary: 'The donor list was locked.' }),
    );
    expect(screen.getByTestId('phil-block-background-task-status')).toHaveTextContent(
      'Did not finish',
    );
    expect(screen.getByTestId('phil-block-background-task')).toHaveTextContent(
      'The donor list was locked.',
    );
    expect(screen.queryByTestId('phil-block-background-task-stop')).toBeNull();
    fireEvent.click(screen.getByTestId('phil-block-background-task-open'));
    expect(follow).toHaveBeenCalledWith('/dashboard?task=t-1');
  });

  it('marks a finished task done with one change to review', () => {
    renderProgress(task({ status: 'done', stepsDone: 2, needsReviewCount: 1 }));
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByTestId('phil-block-background-task')).toHaveTextContent(
      '1 change waits for your review.',
    );
    expect(screen.getByTestId('phil-block-background-task-open')).toHaveTextContent('View result');
  });
});
