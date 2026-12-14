import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TaskRow } from './TaskRow';
import type { AgentTaskRecord } from './types';

const h = vi.hoisted(() => ({
  executeWorkItem: vi.fn(),
  rejectWorkItem: vi.fn(),
}));

vi.mock('@api', () => ({
  assistantActions: {
    executeWorkItem: h.executeWorkItem,
    rejectWorkItem: h.rejectWorkItem,
  },
}));

vi.mock('@features/phil', () => ({
  accentForTab: (tabId: string) => (tabId === 'grants' ? '#9B59B6' : '#D4AF37'),
}));

const record = (over: Partial<AgentTaskRecord> = {}): AgentTaskRecord => ({
  id: 'work_item:wi-1',
  source: 'work_item',
  sourceRowId: 'wi-1',
  status: 'needs_approval',
  title: 'Submit Acme grant application',
  description: 'Drafted from the Acme NOFO',
  workspaceTabId: 'grants',
  createdAt: '2026-07-22T10:00:00Z',
  updatedAt: '2026-07-22T10:05:00Z',
  resolvedAt: null,
  resolution: null,
  failureNote: null,
  conversationId: null,
  draftExecutable: true,
  canDecide: true,
  canRedraft: false,
  entityVersion: 3,
  ...over,
});

describe('TaskRow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.executeWorkItem.mockResolvedValue({ success: true, data: null, message: 'Done.' });
    h.rejectWorkItem.mockResolvedValue({ data: null, error: null });
  });

  it('renders the workspace chip, title, and status', () => {
    render(<TaskRow record={record()} userId="user-1" onDecided={vi.fn()} />);
    expect(screen.getByText('Grants')).toBeInTheDocument();
    expect(screen.getByText('Submit Acme grant application')).toBeInTheDocument();
    expect(screen.getByLabelText(/Needs your approval/)).toBeInTheDocument();
  });

  it('approves through the governed endpoint and reports back honestly', async () => {
    const onDecided = vi.fn();
    render(<TaskRow record={record()} userId="user-1" onDecided={onDecided} />);

    fireEvent.click(screen.getByRole('button', { name: /Approve and run/ }));

    await screen.findByText(/Approved and ran "Submit Acme grant application"/);
    expect(h.executeWorkItem).toHaveBeenCalledWith('wi-1', { userId: 'user-1' });
    expect(onDecided).toHaveBeenCalledTimes(1);
  });

  it('shows the server message when approval is denied and still refetches', async () => {
    h.executeWorkItem.mockResolvedValue({
      success: false,
      data: null,
      message: 'You do not have permission to approve this action.',
    });
    const onDecided = vi.fn();
    render(<TaskRow record={record()} userId="user-1" onDecided={onDecided} />);

    fireEvent.click(screen.getByRole('button', { name: /Approve and run/ }));

    await screen.findByText('You do not have permission to approve this action.');
    expect(onDecided).toHaveBeenCalledTimes(1);
  });

  it('declines with the optimistic-concurrency guard', async () => {
    const onDecided = vi.fn();
    render(<TaskRow record={record()} userId="user-1" onDecided={onDecided} />);

    fireEvent.click(screen.getByRole('button', { name: /Decline/ }));

    await screen.findByText(/Declined "Submit Acme grant application"/);
    expect(h.rejectWorkItem).toHaveBeenCalledWith('wi-1', {
      note: 'Declined from the Tasks surface.',
      expectedEntityVersion: 3,
    });
    expect(onDecided).toHaveBeenCalledTimes(1);
  });

  it('renders read-only for non-approvers', () => {
    render(<TaskRow record={record({ canDecide: false })} userId="user-1" onDecided={vi.fn()} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('Needs your approval')).toBeInTheDocument();
  });

  it('shows the plain failure note on failed records', () => {
    render(
      <TaskRow
        record={record({
          id: 'job:job-1',
          source: 'job',
          sourceRowId: 'job-1',
          status: 'failed',
          resolution: 'failed',
          canDecide: false,
          failureNote: 'Provider timeout',
        })}
        userId={null}
        onDecided={vi.fn()}
      />,
    );
    expect(screen.getByText(/Provider timeout/)).toBeInTheDocument();
  });
});

describe('TaskRow: who proposed it', () => {
  const proposer = {
    kind: 'mcp_key' as const,
    keyId: 'key-1',
    keyName: 'Grant scout',
    actsForUserId: 'user-1',
    clientLabel: 'Claude Desktop',
  };

  it('keeps the plain line on rows Phil proposed', () => {
    render(<TaskRow record={record()} userId="user-1" onDecided={vi.fn()} />);
    expect(screen.queryByTestId('task-row-proposer')).toBeNull();
    expect(screen.queryByText(/Proposed by/)).toBeNull();
  });

  it('names the key beside the timestamp, for the person it acts for', () => {
    render(<TaskRow record={record({ proposer })} userId="user-1" onDecided={vi.fn()} />);
    const mark = screen.getByTestId('task-row-proposer');
    expect(mark).toHaveTextContent('Proposed by Grant scout for you');
    expect(mark).not.toHaveTextContent('Claude Desktop');
    // Beside the timestamp: the line still opens with it and keeps the description.
    const line = mark.parentElement?.textContent ?? '';
    expect(line.startsWith('Requested')).toBe(true);
    expect(line).toContain('Drafted from the Acme NOFO');
    // Approving stays exactly as it was.
    expect(screen.getByRole('button', { name: /Approve and run/ })).toBeInTheDocument();
  });

  it('does not say "for you" to someone the key does not act for', () => {
    render(<TaskRow record={record({ proposer })} userId="user-2" onDecided={vi.fn()} />);
    expect(screen.getByTestId('task-row-proposer')).toHaveTextContent(/^Proposed by Grant scout$/);
  });

  it('says an outside agent when the key name is unknown', () => {
    render(
      <TaskRow
        record={record({ proposer: { ...proposer, keyName: null } })}
        userId={null}
        onDecided={vi.fn()}
      />,
    );
    expect(screen.getByTestId('task-row-proposer')).toHaveTextContent(
      'Proposed by an outside agent',
    );
  });
});

describe('TaskRow: a draft that can no longer run', () => {
  const dead = () => record({ draftExecutable: false, canDecide: false, canRedraft: true });

  beforeEach(() => {
    vi.clearAllMocks();
    h.rejectWorkItem.mockResolvedValue({ data: null, error: null });
  });

  it('withdraws Approve and says why, in plain words', () => {
    render(<TaskRow record={dead()} userId="user-1" onDecided={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Approve and run/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Ask Phil to draft again/ })).toBeInTheDocument();
    expect(screen.getByText(/approving it would fail/)).toBeInTheDocument();
  });

  it('retires the dead row and hands the ask to Phil, in that order', async () => {
    const onDecided = vi.fn();
    const prompts: string[] = [];
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ prompt?: string }>).detail;
      if (detail?.prompt) prompts.push(detail.prompt);
    };
    window.addEventListener('open-phil', listener);
    try {
      render(<TaskRow record={dead()} userId="user-1" onDecided={onDecided} />);
      fireEvent.click(screen.getByRole('button', { name: /Ask Phil to draft again/ }));
      await screen.findByText(/Asked Phil to draft/);

      expect(h.rejectWorkItem).toHaveBeenCalledWith('wi-1', {
        note: expect.stringContaining('no runnable action left'),
        expectedEntityVersion: 3,
      });
      expect(prompts).toHaveLength(1);
      expect(prompts[0]).toContain('Submit Acme grant application');
      expect(onDecided).toHaveBeenCalled();
    } finally {
      window.removeEventListener('open-phil', listener);
    }
  });

  it('does not hand anything to Phil when the row could not be retired', async () => {
    h.rejectWorkItem.mockResolvedValue({ data: null, error: new Error('gone') });
    const prompts: string[] = [];
    const listener = () => prompts.push('sent');
    window.addEventListener('open-phil', listener);
    try {
      render(<TaskRow record={dead()} userId="user-1" onDecided={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: /Ask Phil to draft again/ }));
      await screen.findByText(/Could not retire that draft/);
      expect(prompts).toHaveLength(0);
    } finally {
      window.removeEventListener('open-phil', listener);
    }
  });
});

describe('TaskRow: domain review mini-apps and proof-lock guard', () => {
  it('renders the disbursement review mini-app and disables Approve when proofValid is false', () => {
    render(
      <TaskRow
        record={record({
          title: 'Disburse $1,450 rent assistance',
          domainReview: {
            kind: 'disbursement',
            payeeReference: 'Oakwood Apartments LLC (Maria G.)',
            amountLabel: '$1,450.00',
            fundSource: 'Emergency Housing Fund',
            proofValid: false,
            dualApproverStatus: 'Dual approval required (awaiting second approver)',
          },
        })}
        userId="user-1"
        onDecided={vi.fn()}
      />,
    );

    expect(screen.getByTestId('review-card-disbursement')).toBeInTheDocument();
    expect(screen.getByText('Blocked: missing or expired proof')).toBeInTheDocument();
    const approveBtn = screen.getByRole('button', { name: /Approve and run/i });
    expect(approveBtn).toBeDisabled();
    fireEvent.click(approveBtn);
    expect(h.executeWorkItem).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Decline/i })).not.toBeDisabled();
  });
});
