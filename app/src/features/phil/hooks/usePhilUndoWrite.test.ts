// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const philUndoWrite = vi.hoisted(() => vi.fn());
vi.mock('@api', () => ({ intelligenceApi: { philUndoWrite } }));

import { formatUndoCountdown, usePhilUndoWrite } from './usePhilUndoWrite';

const START = Date.parse('2026-12-09T18:00:00.000Z');
const UNDO_UNTIL = '2026-12-09T18:02:00.000Z';
const AUDIT = 'e7a2c0d1-1111-4222-8333-444455556666';

describe('usePhilUndoWrite', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
    philUndoWrite.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  const render = () =>
    renderHook(() =>
      usePhilUndoWrite({ nonprofitId: 'np1', auditRecordId: AUDIT, undoUntil: UNDO_UNTIL }),
    );

  it('counts down to the server deadline and stops at zero', () => {
    const { result } = render();
    expect(result.current.secondsLeft).toBe(120);
    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    expect(result.current.secondsLeft).toBe(118);
    act(() => {
      vi.advanceTimersByTime(200_000);
    });
    expect(result.current.secondsLeft).toBe(0);
    expect(formatUndoCountdown(118)).toBe('1:58');
    expect(formatUndoCountdown(0)).toBe('0:00');
  });

  it('undoes inside the window with the full audit row id', async () => {
    philUndoWrite.mockResolvedValue({ ok: true, message: 'Undone.', auditId: 'f00d1234' });
    const { result } = render();
    await act(async () => {
      await result.current.undo();
    });
    expect(philUndoWrite).toHaveBeenCalledWith({ nonprofitId: 'np1', auditRecordId: AUDIT });
    expect(result.current.state).toEqual({ status: 'undone', message: 'Undone.' });
  });

  it('keeps the server refusal message, retryable only for a failed check', async () => {
    philUndoWrite.mockResolvedValueOnce({
      ok: false,
      reason: 'record_has_activity',
      message: 'People already responded to it, so I left it.',
    });
    const { result } = render();
    await act(async () => {
      await result.current.undo();
    });
    expect(result.current.state).toEqual({
      status: 'refused',
      reason: 'record_has_activity',
      message: 'People already responded to it, so I left it.',
      retryable: false,
    });

    philUndoWrite.mockResolvedValueOnce({
      ok: false,
      reason: 'check_failed',
      message: 'Could not check the record.',
    });
    await act(async () => {
      await result.current.undo();
    });
    expect(result.current.state).toMatchObject({ status: 'refused', retryable: true });
  });
});
