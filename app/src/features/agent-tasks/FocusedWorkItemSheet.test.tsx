import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FocusedWorkItemSheet } from './FocusedWorkItemSheet';
import { EDIT_RESOLUTION_NOTE } from './taskEdit';
import type { AgentTaskRecord } from './types';

const mocks = vi.hoisted(() => ({
  executeWorkItem: vi.fn(),
  rejectWorkItem: vi.fn(),
}));

vi.mock('@api', () => ({
  assistantActions: {
    executeWorkItem: mocks.executeWorkItem,
    rejectWorkItem: mocks.rejectWorkItem,
  },
}));

vi.mock('@features/phil', () => ({
  accentForTab: () => 'var(--ml-color-accent-gold)',
}));

const WORK_ITEM_UUID = '550e8400-e29b-41d4-a716-446655440000';

function makeRecord(over: Partial<AgentTaskRecord> = {}): AgentTaskRecord {
  return {
    id: `work_item:${WORK_ITEM_UUID}`,
    source: 'work_item',
    sourceRowId: WORK_ITEM_UUID,
    status: 'needs_approval',
    title: 'Record $25,000 Oakland Youth Arts award',
    description:
      'Record the Oakland Youth Arts award\nGrant: Oakland Youth Arts, due 12 Mar 2026\nAsked in chat: "Log the $25k award"',
    workspaceTabId: 'grants',
    createdAt: '2026-11-18T18:00:00Z',
    updatedAt: '2026-11-18T18:02:00Z',
    resolvedAt: null,
    resolution: null,
    failureNote: null,
    conversationId: 'conv-1',
    draftExecutable: true,
    canDecide: true,
    canRedraft: false,
    entityVersion: 3,
    observedClock: 10,
    changesSinceProposal: 2,
    orgClockAtLoad: 12,
    proposer: null,
    ...over,
  };
}

describe('FocusedWorkItemSheet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, '', '/dashboard?tab=home');
  });

  it('renders nothing when no workItem param or prop is present', () => {
    render(
      <FocusedWorkItemSheet
        records={[makeRecord()]}
        loading={false}
        error={false}
        userId="user-1"
        viewerCanApprove
        onDecided={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('focused-work-item-sheet')).toBeNull();
  });

  it('shows a loading state while the ledger fetches for a ?workItem= deep link', () => {
    window.history.replaceState({}, '', `/dashboard?tab=home&workItem=${WORK_ITEM_UUID}`);
    render(
      <FocusedWorkItemSheet
        records={[]}
        loading
        error={false}
        userId="user-1"
        viewerCanApprove
        onDecided={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    expect(
      screen.getByRole('dialog', { name: 'Review proposed workspace change' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading work item' })).toBeInTheDocument();
  });

  it('approves and runs a pending item through assistantActions.executeWorkItem and refetches', async () => {
    mocks.executeWorkItem.mockResolvedValue({ success: true, message: 'Executed' });
    const onDecided = vi.fn();
    const rec = makeRecord();

    render(
      <FocusedWorkItemSheet
        records={[rec]}
        loading={false}
        error={false}
        userId="user-approver"
        viewerCanApprove
        onDecided={onDecided}
        onRetry={vi.fn()}
        focusedWorkItemId={WORK_ITEM_UUID}
      />,
    );

    expect(screen.getByText('Record $25,000 Oakland Youth Arts award')).toBeInTheDocument();
    expect(screen.getByText(/Grant: Oakland Youth Arts, due 12 Mar 2026/)).toBeInTheDocument();
    expect(screen.getByText(/2 changes since Phil proposed this/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Approve & Run/i }));

    await waitFor(() => {
      expect(mocks.executeWorkItem).toHaveBeenCalledWith(WORK_ITEM_UUID, {
        userId: 'user-approver',
        observedClock: 12,
      });
    });
    expect(onDecided).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText('Approved and ran "Record $25,000 Oakland Youth Arts award".'),
    ).toBeInTheDocument();
  });

  it('declines or edits with Phil through assistantActions.rejectWorkItem', async () => {
    mocks.rejectWorkItem.mockResolvedValue({ ok: true });
    const onDecided = vi.fn();
    const openPhil = vi.fn();
    window.addEventListener('open-phil', openPhil);

    const { rerender } = render(
      <FocusedWorkItemSheet
        records={[makeRecord()]}
        loading={false}
        error={false}
        userId="user-approver"
        viewerCanApprove
        onDecided={onDecided}
        onRetry={vi.fn()}
        focusedWorkItemId={WORK_ITEM_UUID}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Edit with Phil/i }));
    await waitFor(() => {
      expect(mocks.rejectWorkItem).toHaveBeenCalledWith(WORK_ITEM_UUID, {
        note: EDIT_RESOLUTION_NOTE,
        expectedEntityVersion: 3,
      });
    });
    expect(openPhil).toHaveBeenCalledTimes(1);
    window.removeEventListener('open-phil', openPhil);

    rerender(
      <FocusedWorkItemSheet
        records={[makeRecord({ id: 'work_item:wi-2', sourceRowId: 'wi-2', entityVersion: 5 })]}
        loading={false}
        error={false}
        userId="user-approver"
        viewerCanApprove
        onDecided={onDecided}
        onRetry={vi.fn()}
        focusedWorkItemId="wi-2"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /^Decline$/i }));
    await waitFor(() => {
      expect(mocks.rejectWorkItem).toHaveBeenCalledWith('wi-2', {
        note: 'Declined from the mobile sign-off sheet.',
        expectedEntityVersion: 5,
      });
    });
  });

  it('shows honest receipts for already-decided items and missing items', () => {
    const executed = makeRecord({
      status: 'done',
      resolution: 'executed',
      resolvedAt: '2026-11-18T19:00:00Z',
      canDecide: false,
    });
    const { rerender } = render(
      <FocusedWorkItemSheet
        records={[executed]}
        loading={false}
        error={false}
        userId="user-1"
        viewerCanApprove
        onDecided={vi.fn()}
        onRetry={vi.fn()}
        focusedWorkItemId={WORK_ITEM_UUID}
      />,
    );

    expect(screen.getByTestId('focused-work-item-decided')).toHaveTextContent(
      'This item has already been approved and run.',
    );
    expect(screen.queryByRole('button', { name: /Approve & Run/i })).toBeNull();

    rerender(
      <FocusedWorkItemSheet
        records={[executed]}
        loading={false}
        error={false}
        userId="user-1"
        viewerCanApprove
        onDecided={vi.fn()}
        onRetry={vi.fn()}
        focusedWorkItemId="99999999-9999-4999-8999-999999999999"
      />,
    );

    expect(screen.getByTestId('focused-work-item-missing')).toHaveTextContent(
      'Work item not found in this workspace',
    );
  });

  it('strips workItem from window.location.search via replaceState when closed', () => {
    window.history.replaceState(
      { from: 'imessage' },
      '',
      `/dashboard?tab=home&workItem=${WORK_ITEM_UUID}#trail`,
    );
    const replaceSpy = vi.spyOn(window.history, 'replaceState');

    render(
      <FocusedWorkItemSheet
        records={[makeRecord()]}
        loading={false}
        error={false}
        userId="user-1"
        viewerCanApprove
        onDecided={vi.fn()}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByTestId('focused-work-item-sheet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close review sheet' }));

    expect(replaceSpy).toHaveBeenCalled();
    expect(window.location.search).toBe('?tab=home');
    expect(window.location.hash).toBe('#trail');
    expect(screen.queryByTestId('focused-work-item-sheet')).toBeNull();
    replaceSpy.mockRestore();
  });

  it('renders no record keys, uuids, or unspecified-record copy', () => {
    const leakedUuid = '550e8400-e29b-41d4-a716-446655440111';
    render(
      <FocusedWorkItemSheet
        records={[
          makeRecord({
            description: [
              'Record the Oakland Youth Arts award',
              'Grant: Oakland Youth Arts, due 12 Mar 2026',
              `Record: opportunityId=${leakedUuid}`,
              'Record: not specified by the staged action',
              `Program id: ${leakedUuid}`,
            ].join('\n'),
            stagedFields: [
              {
                key: 'program_id',
                label: 'Program id',
                type: 'text',
                value: '550e8400-e29b-41d4-a716-446655440222',
              },
              { key: 'amount', label: 'Amount', type: 'number', value: 25000 },
            ],
          }),
        ]}
        loading={false}
        error={false}
        userId="user-approver"
        viewerCanApprove
        onDecided={vi.fn()}
        onRetry={vi.fn()}
        focusedWorkItemId={WORK_ITEM_UUID}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Edit values/i }));
    const sheet = screen.getByTestId('focused-work-item-sheet');
    const inputs = Array.from(sheet.querySelectorAll('input, textarea')).map(
      (node) => (node as HTMLInputElement).value,
    );
    const visible = `${sheet.textContent ?? ''} ${inputs.join(' ')}`;
    expect(visible).toContain('Grant: Oakland Youth Arts, due 12 Mar 2026');
    expect(visible).toContain('Amount');
    expect(visible).not.toMatch(/_id\b/);
    expect(visible).not.toMatch(/\b[a-z]+(?:[A-Z][A-Za-z0-9]*)*Id\b/);
    expect(visible).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    expect(visible).not.toMatch(/not specified by the staged action/);
    expect(visible).not.toMatch(/Program id/i);
  });

  it('renders domain review cards in the 1-tap sheet and disables Approve & Run when proofValid is false', () => {
    render(
      <FocusedWorkItemSheet
        records={[
          makeRecord({
            title: 'Disburse $1,450 rent assistance',
            domainReview: {
              kind: 'disbursement',
              payeeReference: 'Oakwood Apartments LLC (Maria G.)',
              amountLabel: '$1,450.00',
              fundSource: 'Emergency Housing Fund',
              proofValid: false,
              dualApproverStatus: '1 of 2 approvals recorded',
            },
          }),
        ]}
        loading={false}
        error={false}
        userId="user-approver"
        viewerCanApprove
        onDecided={vi.fn()}
        onRetry={vi.fn()}
        focusedWorkItemId={WORK_ITEM_UUID}
      />,
    );

    expect(screen.getByTestId('review-card-disbursement')).toBeInTheDocument();
    expect(screen.getByText('Blocked: missing or expired proof')).toBeInTheDocument();
    const approveBtn = screen.getByRole('button', { name: /Approve & Run/i });
    expect(approveBtn).toBeDisabled();
    fireEvent.click(approveBtn);
    expect(mocks.executeWorkItem).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /^Decline$/i })).not.toBeDisabled();
  });
});
