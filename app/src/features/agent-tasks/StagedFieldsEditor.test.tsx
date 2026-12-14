import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TaskRow } from './TaskRow';
import { parseStagedFields } from './stagedFields';
import type { AgentTaskRecord } from './types';

/**
 * Edit on a proposal with staged values opens them in place. Saving sends only
 * what changed, typed like the staged value, and the row is NOT withdrawn: it
 * stays waiting for the same approver. An invalid edit is refused, by the
 * editor or by the server, and nothing is withdrawn either way.
 */

const h = vi.hoisted(() => ({
  executeWorkItem: vi.fn(),
  rejectWorkItem: vi.fn(),
  editWorkItemArgs: vi.fn(),
}));

vi.mock('@api', () => ({
  assistantActions: { executeWorkItem: h.executeWorkItem, rejectWorkItem: h.rejectWorkItem },
  intelligenceApi: { editWorkItemArgs: h.editWorkItemArgs },
}));

vi.mock('@features/phil', () => ({ accentForTab: () => '#9B59B6' }));

const DRAFT = {
  kind: 'phil_v3_staged_action',
  executor: 'assistant_action',
  taskAction: {
    target: 'sid-expense-intake',
    args: {
      vendor: 'Acme Suply',
      amount: 1250,
      paid: false,
      tags: ['ops'],
      __from: { read: 'failed' },
      operation_key: 'k-1',
    },
  },
};

const record = (over: Partial<AgentTaskRecord> = {}): AgentTaskRecord => ({
  id: 'work_item:wi-1',
  source: 'work_item',
  sourceRowId: 'wi-1',
  status: 'needs_approval',
  title: 'Record the Acme bill',
  description: null,
  workspaceTabId: 'financials',
  createdAt: '2026-11-29T10:00:00Z',
  updatedAt: '2026-11-29T10:05:00Z',
  resolvedAt: null,
  resolution: null,
  failureNote: null,
  conversationId: null,
  draftExecutable: true,
  canDecide: true,
  canRedraft: false,
  entityVersion: 4,
  observedClock: null,
  changesSinceProposal: null,
  orgClockAtLoad: null,
  stagedFields: parseStagedFields(DRAFT),
  ...over,
});

describe('TaskRow in-place Edit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.editWorkItemArgs.mockResolvedValue({ data: { id: 'wi-1' }, error: null });
  });

  it('saves the corrected values and keeps the proposal pending, never withdrawing it', async () => {
    const onDecided = vi.fn();
    render(<TaskRow record={record()} userId="user-1" onDecided={onDecided} />);

    fireEvent.click(screen.getByRole('button', { name: /Edit values: Record the Acme bill/ }));
    fireEvent.change(screen.getByLabelText('Vendor'), { target: { value: 'Acme Supply' } });
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '1520' } });
    fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));

    await screen.findByText(/Saved your changes to "Record the Acme bill"/);
    expect(h.editWorkItemArgs).toHaveBeenCalledWith({
      workItemId: 'wi-1',
      edits: { vendor: 'Acme Supply', amount: 1520 },
      expectedEntityVersion: 4,
    });
    expect(h.rejectWorkItem).not.toHaveBeenCalled();
    expect(h.executeWorkItem).not.toHaveBeenCalled();
    expect(onDecided).toHaveBeenCalledTimes(1);
  });

  it('refuses an invalid number before calling the server', () => {
    render(<TaskRow record={record()} userId="user-1" onDecided={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Edit values/ }));
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: 'twelve hundred' } });
    fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));

    expect(screen.getByRole('alert')).toHaveTextContent('Amount must be a number.');
    expect(h.editWorkItemArgs).not.toHaveBeenCalled();
  });

  it("shows the server's refusal and keeps the editor open", async () => {
    h.editWorkItemArgs.mockResolvedValue({
      data: null,
      error: { message: 'Field "vendor" must be string, got number' },
    });
    const onDecided = vi.fn();
    render(<TaskRow record={record()} userId="user-1" onDecided={onDecided} />);
    fireEvent.click(screen.getByRole('button', { name: /Edit values/ }));
    fireEvent.change(screen.getByLabelText('Vendor'), { target: { value: 'Acme Supply' } });
    fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('must be string');
    expect(screen.getByRole('button', { name: /Save changes/ })).toBeInTheDocument();
    expect(onDecided).not.toHaveBeenCalled();
    expect(h.rejectWorkItem).not.toHaveBeenCalled();
  });

  it('falls back to Edit with Phil when there is nothing to correct in place', () => {
    render(<TaskRow record={record({ stagedFields: [] })} userId="user-1" onDecided={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Edit with Phil/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit values/ })).toBeNull();
  });
});
