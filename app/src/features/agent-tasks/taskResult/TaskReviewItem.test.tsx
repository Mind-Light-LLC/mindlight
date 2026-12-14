import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { PhilWorkItemRow } from '@api';
import { buildLedger } from '../agentTaskLedger';
import type { AgentTaskRecord } from '../types';
import { TaskReviewItem } from './TaskReviewItem';

/** Approve and reject on one staged change go through the governed work-item path. */

const mocks = vi.hoisted(() => ({
  executeWorkItem: vi.fn(),
  rejectWorkItem: vi.fn(),
  trackEvent: vi.fn(),
}));

vi.mock('@api', () => ({
  assistantActions: {
    executeWorkItem: mocks.executeWorkItem,
    rejectWorkItem: mocks.rejectWorkItem,
  },
}));
vi.mock('@lib/monitoring', () => ({ trackEvent: mocks.trackEvent }));

function record(canApprove = true): AgentTaskRecord {
  const row = {
    id: 'wi-1',
    nonprofit_id: 'np-1',
    status: 'pending_approval',
    title: 'Merge Ana Ruiz',
    description: 'Ana Ruiz appears twice. Merge them?',
    capability_key: 'volunteer-merge',
    assistant_key: 'phil',
    conversation_id: null,
    created_at: '2026-12-09T17:46:00.000Z',
    updated_at: '2026-12-09T17:46:00.000Z',
    executed_at: null,
    rejected_at: null,
    entity_version: 4,
    observed_clock: 17,
    draft_action: {},
    approval_route: { origin: 'agent:task-1' },
    requested_by: null,
  } as PhilWorkItemRow;
  const [built] = buildLedger([row], [], canApprove, () => true);
  return built;
}

beforeEach(() => {
  mocks.executeWorkItem.mockReset().mockResolvedValue({ success: true, data: null, message: '' });
  mocks.rejectWorkItem.mockReset().mockResolvedValue({ data: {}, error: null });
  mocks.trackEvent.mockReset();
});

afterEach(cleanup);

describe('TaskReviewItem', () => {
  it('approve runs the change through executeWorkItem with the clock it was loaded at', async () => {
    const onDecided = vi.fn();
    const r = record();
    render(<TaskReviewItem record={r} userId="user-1" viewerCanApprove onDecided={onDecided} />);
    fireEvent.click(screen.getByRole('button', { name: /approve/i }));
    await waitFor(() =>
      expect(mocks.executeWorkItem).toHaveBeenCalledWith('wi-1', {
        userId: 'user-1',
        observedClock: r.orgClockAtLoad,
      }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Approved and ran "Merge Ana Ruiz".',
    );
    expect(onDecided).toHaveBeenCalledTimes(1);
    expect(mocks.trackEvent).toHaveBeenCalledWith(
      'approval_decided',
      expect.objectContaining({ decision: 'approved', surface: 'agent_task_result' }),
    );
  });

  it('reject passes the version it saw so a stale decision is refused', async () => {
    const onDecided = vi.fn();
    render(
      <TaskReviewItem record={record()} userId="user-1" viewerCanApprove onDecided={onDecided} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /reject/i }));
    await waitFor(() =>
      expect(mocks.rejectWorkItem).toHaveBeenCalledWith('wi-1', {
        note: 'Rejected from the background task result.',
        expectedEntityVersion: 4,
      }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('Rejected "Merge Ana Ruiz".');
    expect(onDecided).toHaveBeenCalledTimes(1);
  });

  it('says so when a run fails or a reject is refused', async () => {
    mocks.executeWorkItem.mockRejectedValueOnce(new Error('offline'));
    render(
      <TaskReviewItem record={record()} userId="user-1" viewerCanApprove onDecided={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /approve/i }));
    expect(await screen.findByRole('status')).toHaveTextContent('That change could not run.');

    mocks.rejectWorkItem.mockResolvedValueOnce({ data: null, error: new Error('decided') });
    fireEvent.click(screen.getByRole('button', { name: /reject/i }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Could not reject that change.'),
    );
  });

  it('a viewer who cannot approve sees who it is waiting on, and no buttons', () => {
    render(
      <TaskReviewItem
        record={record(false)}
        userId="user-2"
        viewerCanApprove={false}
        onDecided={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText(/waiting for a workspace approver/i)).toBeInTheDocument();
  });
});
