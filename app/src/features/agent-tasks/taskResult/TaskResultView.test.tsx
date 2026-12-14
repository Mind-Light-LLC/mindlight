import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { PhilAgentTaskDetail } from '@api/domains/agentTasksDetail';
import type { AgentTaskRecord } from '../types';
import { TaskResultView, type TaskResultViewProps } from './TaskResultView';

/** The result body: what was asked, each step, and distinct loading, error and empty states. */

vi.mock('@api', () => ({
  assistantActions: { executeWorkItem: vi.fn(), rejectWorkItem: vi.fn() },
}));
vi.mock('@lib/monitoring', () => ({ trackEvent: vi.fn() }));

function task(over: Partial<PhilAgentTaskDetail> = {}): PhilAgentTaskDetail {
  return {
    id: '0b7c2c1e-5a3f-4d8e-9a51-2f6b8d1c4e7a',
    threadId: null,
    title: 'Build the Volunteers workspace',
    kind: 'workspace_build',
    status: 'done',
    stepsTotal: 3,
    stepsDone: 2,
    etaSeconds: null,
    notifyChannels: ['inbox'],
    resultSummary: 'Your Volunteers workspace is ready.',
    needsReviewCount: 0,
    stopRequestedAt: null,
    startedAt: '2026-12-09T17:42:00.000Z',
    finishedAt: '2026-12-09T17:47:00.000Z',
    createdAt: '2026-12-09T17:41:30.000Z',
    updatedAt: '2026-12-09T17:47:00.000Z',
    instructions: 'Create the Volunteers workspace.',
    steps: [
      { index: 0, summary: 'Created the workspace.' },
      { index: 1, summary: 'Imported 1,840 shifts.' },
    ],
    workItemIds: [],
    endReason: null,
    ...over,
  };
}

function created(title: string): AgentTaskRecord {
  return { id: `work_item:${title}`, title, workspaceTabId: 'volunteers' } as AgentTaskRecord;
}

function view(over: Partial<TaskResultViewProps> = {}): TaskResultViewProps {
  return {
    task: task(),
    groups: { needsYou: [], created: [], closed: [] },
    itemsLoading: false,
    itemsError: false,
    userId: 'user-1',
    viewerCanApprove: true,
    onDecided: vi.fn(),
    onRetryItems: vi.fn(),
    ...over,
  };
}

afterEach(cleanup);

describe('TaskResultView', () => {
  it('shows the summary, what was asked, and every step in order', () => {
    render(<TaskResultView {...view()} />);
    expect(screen.getByText('Your Volunteers workspace is ready.')).toBeInTheDocument();
    expect(screen.getByText('Create the Volunteers workspace.')).toBeInTheDocument();
    const steps = screen.getAllByTestId('task-step');
    expect(steps).toHaveLength(2);
    expect(steps[0]).toHaveTextContent('Created the workspace.');
    expect(steps[1]).toHaveTextContent('Imported 1,840 shifts.');
    expect(screen.getByText('1 planned step did not run.')).toBeInTheDocument();
  });

  it('a running task with no steps yet says where it is instead of looking empty', () => {
    render(
      <TaskResultView {...view({ task: task({ status: 'running', steps: [], stepsDone: 1 }) })} />,
    );
    expect(screen.getByTestId('task-steps-empty')).toHaveTextContent(
      'Each step shows here when the task ends.',
    );
    expect(screen.queryByText(/did not run/)).toBeNull();
  });

  it('falls back to the title when no instructions were kept', () => {
    render(<TaskResultView {...view({ task: task({ instructions: '' }) })} />);
    expect(screen.getByText('Build the Volunteers workspace')).toBeInTheDocument();
  });

  it('keeps loading, error and confirmed-empty apart for staged changes', () => {
    const onRetryItems = vi.fn();
    const { rerender } = render(<TaskResultView {...view({ itemsLoading: true })} />);
    expect(screen.getByRole('status', { name: 'Loading staged changes' })).toBeInTheDocument();
    expect(screen.queryByTestId('task-needs-empty')).toBeNull();
    expect(screen.queryByTestId('task-created-empty')).toBeNull();

    rerender(<TaskResultView {...view({ itemsError: true, onRetryItems })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the changes');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetryItems).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('task-needs-empty')).toBeNull();

    rerender(<TaskResultView {...view()} />);
    expect(screen.getByTestId('task-needs-empty')).toBeInTheDocument();
    expect(screen.getByTestId('task-created-empty')).toBeInTheDocument();
  });

  it('lists what the task created and counts what was closed', () => {
    render(
      <TaskResultView
        {...view({
          groups: {
            needsYou: [],
            created: [created('Volunteers workspace')],
            closed: [created('Old merge'), created('Older merge')],
          },
        })}
      />,
    );
    expect(screen.getAllByTestId('task-created-item')).toHaveLength(1);
    expect(screen.getByText('Volunteers workspace')).toBeInTheDocument();
    expect(screen.getByText('2 changes were rejected or did not run.')).toBeInTheDocument();
  });
});
