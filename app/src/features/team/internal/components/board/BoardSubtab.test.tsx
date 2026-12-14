import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const list = vi.fn();
const moveTask = vi.fn();
const executeWorkItem = vi.fn();
const rejectWorkItem = vi.fn();
const canExecuteWorkItemDraft = vi.fn();
const editWorkItemArgs = vi.fn();
const listAgentWorkItems = vi.fn();
const listAgentJobs = vi.fn();
const listForNonprofit = vi.fn();
const toast = { success: vi.fn(), error: vi.fn() };

vi.mock('@api', () => ({
  boardItemsApi: {
    list: (...args: unknown[]) => list(...args),
    moveTask: (...args: unknown[]) => moveTask(...args),
  },
  outboundMessagesApi: {
    listForNonprofit: (...args: unknown[]) => listForNonprofit(...args),
  },
  assistantActions: {
    executeWorkItem: (...args: unknown[]) => executeWorkItem(...args),
    rejectWorkItem: (...args: unknown[]) => rejectWorkItem(...args),
    canExecuteWorkItemDraft: (...args: unknown[]) => canExecuteWorkItemDraft(...args),
  },
  agentTaskFeed: {
    listAgentWorkItems: (...args: unknown[]) => listAgentWorkItems(...args),
    listAgentJobs: (...args: unknown[]) => listAgentJobs(...args),
  },
  intelligenceApi: {
    editWorkItemArgs: (...args: unknown[]) => editWorkItemArgs(...args),
  },
}));
vi.mock('@features/phil', () => ({
  accentForTab: () => 'var(--ml-color-accent-gold)',
}));
vi.mock('@features/outbound', () => ({
  isOutboundApprovalEnabled: () => true,
  OutboundApprovalCard: ({
    message,
    onChanged,
  }: {
    message: { id: string; subject?: string | null };
    onChanged?: () => void;
  }) => (
    <button type="button" data-testid={`outbound-card-${message.id}`} onClick={() => onChanged?.()}>
      {message.subject || message.id}
    </button>
  ),
  OutboundApprovalQueue: () => <div data-testid="outbound-queue-log" />,
  EnquiriesPanel: ({ onStaged }: { onStaged: () => void }) => (
    <button type="button" data-testid="mock-enquiries-stage" onClick={onStaged} />
  ),
  PendingWorkList: ({ onStaged }: { onStaged: () => void }) => (
    <button type="button" data-testid="mock-pending-stage" onClick={onStaged} />
  ),
}));
vi.mock('@components/ui/Toast', () => ({ useToast: () => toast }));

import { BoardSubtab } from './BoardSubtab';

const ORG = 'org-1';
const team = [
  {
    id: 'm-ed',
    profile_id: 'u-ed',
    role: 'executive_director',
    status: 'active',
    profiles: { full_name: 'Marcus Hale' },
  },
  {
    id: 'm-ops',
    profile_id: 'u-ops',
    role: 'staff',
    operator_role: 'approver',
    status: 'active',
    profiles: { full_name: 'Dana Whitfield' },
  },
  {
    id: 'm-grants',
    profile_id: 'u-grants',
    role: 'staff',
    status: 'active',
    profiles: { full_name: 'Priya Raman' },
  },
];

const FUTURE = new Date(Date.now() + 36 * 3600 * 1000).toISOString();

const rows = {
  tasks: [
    {
      id: 't-open',
      nonprofit_id: ORG,
      assigner_profile_id: 'u-ed',
      assignee_profile_id: 'u-grants',
      title: 'Draft the LOI',
      body: null,
      status: 'open',
      work_item_id: null,
      due_date: '2026-09-20',
      priority: 'high',
      created_at: '2026-09-16T10:00:00Z',
      updated_at: '2026-09-16T10:00:00Z',
      completed_at: null,
    },
  ],
  workItems: [
    {
      id: 'w-named',
      nonprofit_id: ORG,
      capability_key: 'finance.expense_approval',
      title: 'Reimburse the venue deposit',
      description: 'USD 420 to the community hall.',
      status: 'pending_approval',
      priority: 'medium',
      approval_route: { approverTeamMemberId: 'm-ops' },
      requested_by: 'u-grants',
      assigned_to: null,
      approved_by: null,
      approved_at: null,
      rejected_at: null,
      executed_at: null,
      resolution_note: null,
      escalation_at: FUTURE,
      decided_out_of_route: false,
      entity_version: 2,
      observed_clock: 12,
      created_at: '2026-09-16T11:00:00Z',
      updated_at: '2026-09-16T11:00:00Z',
    },
  ],
};

beforeEach(() => {
  list.mockReset();
  moveTask.mockReset();
  executeWorkItem.mockReset();
  rejectWorkItem.mockReset();
  canExecuteWorkItemDraft.mockReset();
  editWorkItemArgs.mockReset();
  listAgentWorkItems.mockReset();
  listAgentJobs.mockReset();
  listForNonprofit.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  list.mockResolvedValue({ data: rows, error: null });
  listForNonprofit.mockResolvedValue({ data: [], error: null });
  moveTask.mockResolvedValue({
    data: { id: 't-open', status: 'in_progress' },
    error: null,
  });
  executeWorkItem.mockResolvedValue({
    success: true,
    data: null,
    message: 'ok',
  });
  rejectWorkItem.mockResolvedValue({ data: {}, error: null });
  canExecuteWorkItemDraft.mockReturnValue(true);
  editWorkItemArgs.mockResolvedValue({ data: { ok: true }, error: null });
  listAgentWorkItems.mockResolvedValue({
    data: [
      {
        ...rows.workItems[0],
        assistant_key: 'phil',
        conversation_id: null,
        task_id: null,
        draft_action: {
          kind: 'phil_v3_staged_action',
          executable: true,
          actionName: 'expense_request_create',
          payload: { vendor: 'Community Hall', amount: 420 },
          taskAction: {
            target: 'expense_request_create',
            args: { vendor: 'Community Hall', amount: 420 },
          },
        },
        trace: {},
      },
    ],
    orgClock: 14,
    error: null,
  });
  listAgentJobs.mockResolvedValue({ data: [], error: null });
});

async function renderBoard(userId: string, onShowRouting = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <BoardSubtab nonprofitId={ORG} team={team} userId={userId} onShowRouting={onShowRouting} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByTestId('board-columns')).toBeInTheDocument());
  return { onShowRouting };
}

describe('BoardSubtab', () => {
  it('reads the org and lays the cards out by stage', async () => {
    await renderBoard('u-ed');
    expect(list).toHaveBeenCalledWith(ORG);
    expect(screen.getByTestId('board-column-count-open')).toHaveTextContent('1');
    expect(screen.getByTestId('board-column-count-waiting')).toHaveTextContent('1');
    expect(screen.getByTestId('board-column-count-done')).toHaveTextContent('0');
    const waiting = screen.getByTestId('board-column-waiting');
    expect(within(waiting).getByTestId('board-card-waiting')).toHaveTextContent(
      /Waits on Dana Whitfield until .* then any approver/,
    );
  });

  it('folds staged outbound messages into the Waiting for approval column', async () => {
    listForNonprofit.mockResolvedValue({
      data: [
        {
          id: 'out-1',
          nonprofit_id: ORG,
          status: 'staged',
          subject: 'Acknowledge Q3 gift',
        },
      ],
      error: null,
    });
    await renderBoard('u-ops');
    const waiting = screen.getByTestId('board-column-waiting');
    expect(screen.getByTestId('board-column-count-waiting')).toHaveTextContent('2');
    expect(within(waiting).getByTestId('outbound-card-out-1')).toHaveTextContent(
      'Acknowledge Q3 gift',
    );
  });

  it('keeps Approve on the named person while the window is open', async () => {
    await renderBoard('u-ed');
    const waiting = screen.getByTestId('board-column-waiting');
    expect(within(waiting).getByTestId('board-approve')).toBeDisabled();
    expect(within(waiting).getByTestId('board-send-back')).toBeDisabled();
    // The waiting line already says who; no second reason under the buttons.
    expect(within(waiting).queryByTestId('board-decision-reason')).toBeNull();
    expect(screen.getByTestId('board-filter-waiting_on_me')).toHaveTextContent('Waiting on me');
  });

  it('lets the named approver decide through the governed endpoints', async () => {
    await renderBoard('u-ops');
    expect(screen.getByTestId('board-filter-waiting_on_me')).toHaveTextContent('Waiting on me (1)');
    const waiting = screen.getByTestId('board-column-waiting');
    fireEvent.click(within(waiting).getByTestId('board-approve'));
    await waitFor(() => expect(executeWorkItem).toHaveBeenCalledTimes(1));
    expect(executeWorkItem).toHaveBeenCalledWith('w-named', {
      userId: 'u-ops',
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('sends a card back with its entity version, so a stale decision is refused server-side', async () => {
    await renderBoard('u-ops');
    const waiting = screen.getByTestId('board-column-waiting');
    fireEvent.click(within(waiting).getByTestId('board-send-back'));
    await waitFor(() => expect(rejectWorkItem).toHaveBeenCalledTimes(1));
    expect(rejectWorkItem).toHaveBeenCalledWith('w-named', {
      note: 'Sent back from the Board.',
      expectedEntityVersion: 2,
    });
  });

  it('shows a teammate below the floor the reason instead of a button that works', async () => {
    await renderBoard('u-grants');
    const waiting = screen.getByTestId('board-column-waiting');
    expect(within(waiting).getByTestId('board-approve')).toBeDisabled();
    expect(within(waiting).getByTestId('board-decision-reason')).toHaveTextContent(
      /Approver or above/,
    );
  });

  it('moves a task between the stages it owns and reloads', async () => {
    await renderBoard('u-grants');
    const open = screen.getByTestId('board-column-open');
    fireEvent.click(within(open).getByTestId('board-move-in_progress'));
    await waitFor(() => expect(moveTask).toHaveBeenCalledWith('t-open', 'in_progress'));
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
  });

  it('offers no move on a task that is not the viewer’s', async () => {
    await renderBoard('u-ops');
    const open = screen.getByTestId('board-column-open');
    expect(within(open).queryByTestId('board-move-in_progress')).toBeNull();
  });

  it('filters to Mine and points at Routing', async () => {
    const { onShowRouting } = await renderBoard('u-grants');
    fireEvent.click(screen.getByTestId('board-filter-mine'));
    expect(screen.getByTestId('board-column-count-open')).toHaveTextContent('1');
    expect(screen.getByTestId('board-column-count-waiting')).toHaveTextContent('1');
    fireEvent.click(screen.getByTestId('board-show-routing'));
    expect(onShowRouting).toHaveBeenCalledTimes(1);
  });

  it('says so when the read is refused', async () => {
    list.mockResolvedValue({
      data: null,
      error: new Error('permission denied'),
    });
    await renderBoard('u-ed');
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the board.');
  });

  it('offers 1-click Change route on a card routed to another teammate', async () => {
    const { onShowRouting } = await renderBoard('u-ed');
    const waiting = screen.getByTestId('board-column-waiting');
    expect(within(waiting).getByTestId('board-named-elsewhere')).toHaveTextContent(
      /Waits on Dana Whitfield until/,
    );
    fireEvent.click(within(waiting).getByTestId('board-card-change-route'));
    expect(onShowRouting).toHaveBeenCalledTimes(1);
  });

  it('opens FocusedWorkItemSheet via Review details or card title, edits staged fields, and refreshes', async () => {
    await renderBoard('u-ops');
    const waiting = screen.getByTestId('board-column-waiting');

    fireEvent.click(within(waiting).getByTestId('board-inspect'));
    const dialog = await screen.findByRole('dialog', { name: 'Review proposed workspace change' });
    expect(await within(dialog).findByText('Reimburse the venue deposit')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /Edit values/i }));
    const amountInput = within(dialog).getByLabelText('Amount');
    fireEvent.change(amountInput, { target: { value: '475' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Save changes/i }));

    await waitFor(() =>
      expect(editWorkItemArgs).toHaveBeenCalledWith({
        workItemId: 'w-named',
        edits: { amount: 475 },
        expectedEntityVersion: 2,
      }),
    );
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));

    // Closing the sheet and clicking the card title reopens it cleanly.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close review sheet' }));
    await waitFor(() => expect(screen.queryByTestId('focused-work-item-sheet')).toBeNull());

    fireEvent.click(within(waiting).getByTestId('board-card-title-inspect'));
    expect(
      await screen.findByRole('dialog', { name: 'Review proposed workspace change' }),
    ).toBeInTheDocument();
  });

  it('handles move/decision errors, outbound log toggle, failed outbound, and decided work items', async () => {
    const past = new Date(Date.now() - 3600 * 1000).toISOString();
    list.mockResolvedValue({
      data: {
        tasks: [rows.tasks[0], { ...rows.tasks[0], id: 't-cancelled', status: 'cancelled' }],
        workItems: [
          { ...rows.workItems[0], escalation_at: past },
          { ...rows.workItems[0], id: 'w-rejected', status: 'rejected', priority: 'high' },
        ],
      },
      error: null,
    });
    listForNonprofit.mockResolvedValue({
      data: [{ id: 'out-fail', nonprofit_id: ORG, status: 'failed', subject: 'Bounced email' }],
      error: null,
    });
    moveTask.mockResolvedValueOnce({
      data: null,
      error: new Error('row-level security policy violation'),
    });
    executeWorkItem.mockResolvedValueOnce({ success: false, data: null, message: 'Gate refused' });
    rejectWorkItem.mockResolvedValueOnce({ data: null, error: { message: 'stale' } });

    await renderBoard('u-ed');
    expect(screen.getByText(/Deciding here records that it was out of route/)).toBeInTheDocument();
    expect(screen.getByTestId('board-outbound-failed')).toHaveTextContent('Bounced email');

    fireEvent.click(screen.getByTestId('board-toggle-outbound-log'));
    expect(screen.getByTestId('outbound-queue-log')).toBeInTheDocument();

    const open = screen.getByTestId('board-column-open');
    fireEvent.click(within(open).getByTestId('board-move-in_progress'));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Only the person a task is assigned to, or who assigned it, can move it.',
      ),
    );

    const waiting = screen.getByTestId('board-column-waiting');
    fireEvent.click(within(waiting).getByTestId('board-approve'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Gate refused'));

    fireEvent.click(within(waiting).getByTestId('board-send-back'));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Could not send that back. It may already be decided.',
      ),
    );

    const done = screen.getByTestId('board-column-done');
    fireEvent.click(within(done).getByTestId('board-inspect'));
    expect(
      await screen.findByRole('dialog', { name: 'Review proposed workspace change' }),
    ).toBeInTheDocument();
  });

  it('covers thrown decision handlers, generic move error, and outbound refresh callbacks', async () => {
    listForNonprofit.mockResolvedValue({
      data: [
        { id: 'out-staged', nonprofit_id: ORG, status: 'staged', subject: 'Draft thank-you' },
        { id: 'out-failed', nonprofit_id: ORG, status: 'failed', subject: 'Failed send' },
      ],
      error: null,
    });
    moveTask.mockResolvedValueOnce({ data: null, error: new Error('') });
    executeWorkItem.mockRejectedValueOnce(new Error('network down'));
    rejectWorkItem.mockRejectedValueOnce(new Error('network down'));

    await renderBoard('u-ops');
    fireEvent.click(screen.getByTestId('outbound-card-out-staged'));
    fireEvent.click(screen.getByTestId('outbound-card-out-failed'));
    fireEvent.click(screen.getByTestId('mock-enquiries-stage'));
    fireEvent.click(screen.getByTestId('mock-pending-stage'));

    const waiting = screen.getByTestId('board-column-waiting');
    fireEvent.click(within(waiting).getByTestId('board-approve'));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Could not approve that. Try again in a moment.'),
    );

    fireEvent.click(within(waiting).getByTestId('board-send-back'));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Could not send that back. It may already be decided.',
      ),
    );

    // Also exercise generic non-RLS task move error for a task assignee.
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <BoardSubtab nonprofitId={ORG} team={team} userId="u-grants" onShowRouting={vi.fn()} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getAllByTestId('board-column-open')).toHaveLength(2));
    fireEvent.click(
      within(screen.getAllByTestId('board-column-open')[1]).getByTestId('board-move-in_progress'),
    );
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not move that task.'));

    // Also cover empty executeWorkItem message and null userId inspector branch.
    executeWorkItem.mockResolvedValueOnce({ success: false, data: null, message: '' });
    fireEvent.click(within(waiting).getByTestId('board-approve'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not approve that.'));

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <BoardSubtab nonprofitId={ORG} team={team} userId={null} onShowRouting={vi.fn()} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getAllByTestId('board-column-waiting')).toHaveLength(3));
    fireEvent.click(
      within(screen.getAllByTestId('board-column-waiting')[2]).getByTestId('board-inspect'),
    );
    expect(await screen.findAllByTestId('focused-work-item-sheet')).toHaveLength(1);
  });
});
