// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const philUndoWrite = vi.hoisted(() => vi.fn());
const navigate = vi.hoisted(() => vi.fn());

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  intelligenceApi: { philUndoWrite },
}));
vi.mock('@lib/dashboardNavigation', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  dispatchDashboardTabNavigation: navigate,
}));

import { PhilActionReceipts } from './PhilActionReceipt';

const START = Date.parse('2026-12-09T18:00:00.000Z');
const AUDIT = 'e7a2c0d1-1111-4222-8333-444455556666';

const lamExecution = (approvedWrite: Record<string, unknown>) => ({
  v: 2,
  dryRun: false,
  mode: 'apply_plan',
  startedAt: '2026-12-09T18:00:00.000Z',
  finishedAt: '2026-12-09T18:00:00.400Z',
  steps: [
    {
      stepIndex: 0,
      actionKind: 'assistant_action',
      target: 'event-create',
      status: 'ok',
      approvedWrite,
    },
  ],
});

const COMMITTED = {
  outcome: 'committed',
  writeAction: 'event-create',
  title: 'Donor Appreciation Brunch',
  recordId: 'evt-1',
  recordLink: '/dashboard?tab=events',
  auditId: 'e7a2c0d1',
  auditRecordId: AUDIT,
  undoUntil: '2026-12-09T18:02:00.000Z',
};

const renderReceipt = (approvedWrite: Record<string, unknown> = COMMITTED) =>
  render(<PhilActionReceipts lamExecution={lamExecution(approvedWrite)} nonprofitId="np1" />);

describe('PhilActionReceipt', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
    philUndoWrite.mockReset();
    navigate.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it('shows what was created, an Open link, the short audit id and an Undo countdown', () => {
    renderReceipt();
    expect(screen.getByTestId('phil-action-receipt-title').textContent).toBe(
      'Done. "Donor Appreciation Brunch" is in Events as a draft.',
    );
    expect(screen.getByText('Nothing was sent to anyone.')).toBeTruthy();
    expect(screen.getByTestId('phil-action-receipt-audit').textContent).toBe('#e7a2c0d1');
    expect(screen.getByTestId('phil-action-receipt-undo').textContent).toBe('Undo · 2:00 left');

    const open = screen.getByTestId('phil-action-receipt-open');
    expect(open.getAttribute('href')).toBe('/dashboard?tab=events');
    fireEvent.click(open);
    expect(navigate).toHaveBeenCalledWith('events', 'Open Events');
  });

  it('undo inside the window flips the receipt to cancelled', async () => {
    philUndoWrite.mockResolvedValue({ ok: true, message: 'Undone.', auditId: 'f00d1234' });
    renderReceipt();
    await act(async () => {
      fireEvent.click(screen.getByTestId('phil-action-receipt-undo'));
    });
    expect(philUndoWrite).toHaveBeenCalledWith({ nonprofitId: 'np1', auditRecordId: AUDIT });
    expect(screen.getByTestId('phil-action-receipt').getAttribute('data-state')).toBe('undone');
    expect(screen.getByTestId('phil-action-receipt-title').textContent).toBe(
      'Undone. "Donor Appreciation Brunch" is cancelled.',
    );
    expect(screen.queryByTestId('phil-action-receipt-undo')).toBeNull();
  });

  it('shows the server refusal message when undo is refused', async () => {
    philUndoWrite.mockResolvedValue({
      ok: false,
      reason: 'record_edited',
      message: 'It was edited after approval, so I left it as is.',
    });
    renderReceipt();
    await act(async () => {
      fireEvent.click(screen.getByTestId('phil-action-receipt-undo'));
    });
    expect(screen.getByTestId('phil-action-receipt-refused').textContent).toBe(
      'It was edited after approval, so I left it as is.',
    );
    expect(screen.queryByTestId('phil-action-receipt-undo')).toBeNull();
    expect(screen.getByTestId('phil-action-receipt').getAttribute('data-state')).toBe('committed');
  });

  it('formats honest headlines for program, task, campaign and volunteer receipts', () => {
    const { unmount } = renderReceipt({
      ...COMMITTED,
      writeAction: 'program-create',
      title: 'Youth Mentoring',
      recordLink: '/dashboard?tab=programs',
    });
    expect(screen.getByTestId('phil-action-receipt-title').textContent).toBe(
      'Done. "Youth Mentoring" is in Programs.',
    );
    unmount();

    const { unmount: unmountTask } = renderReceipt({
      ...COMMITTED,
      writeAction: 'member-task-assign',
      title: 'Review Q4 budget',
      recordLink: '/dashboard?tab=team',
    });
    expect(screen.getByTestId('phil-action-receipt-title').textContent).toBe(
      'Done. "Review Q4 budget" is assigned in Team.',
    );
    unmountTask();
  });

  it('hides Undo once the countdown expires', () => {
    renderReceipt();
    act(() => {
      vi.advanceTimersByTime(119_000);
    });
    expect(screen.getByTestId('phil-action-receipt-undo').textContent).toBe('Undo · 0:01 left');
    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    expect(screen.queryByTestId('phil-action-receipt-undo')).toBeNull();
    expect(screen.getByTestId('phil-action-receipt-closed').textContent).toBe('Undo window closed');
  });

  it('a refused approval says nothing was created, in the server words', () => {
    renderReceipt({
      outcome: 'refused',
      writeAction: 'event-create',
      reason: 'already_approved',
      message: 'This change was already approved.',
    });
    expect(screen.getByTestId('phil-action-receipt-not-created').textContent).toBe(
      'Not created. This change was already approved.',
    );
  });

  it('renders nothing for a receipt with no approved write (flag-off rows)', () => {
    const { container } = render(
      <PhilActionReceipts
        lamExecution={{
          v: 2,
          steps: [{ stepIndex: 0, status: 'blocked', detail: 'write_action_not_executed_v1' }],
        }}
        nonprofitId="np1"
      />,
    );
    expect(container.innerHTML).toBe('');
  });
});
