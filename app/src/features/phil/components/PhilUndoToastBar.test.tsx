import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { PhilUndoToastBar } from './PhilUndoToastBar';

describe('PhilUndoToastBar', () => {
  afterEach(() => vi.useRealTimers());

  it('counts down and dismisses at zero', () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(
      <PhilUndoToastBar
        summary="Sent"
        undoWindowSeconds={3}
        onUndo={vi.fn()}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByTestId('phil-undo-countdown').textContent).toBe('3s');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('phil-undo-countdown').textContent).toBe('2s');
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onDismiss).toHaveBeenCalled();
  });

  it('defaults to 30s and fires Undo', () => {
    const onUndo = vi.fn();
    render(<PhilUndoToastBar summary="Sent" onUndo={onUndo} onDismiss={vi.fn()} />);
    expect(screen.getByTestId('phil-undo-countdown').textContent).toBe('30s');
    fireEvent.click(screen.getByText('Undo'));
    expect(onUndo).toHaveBeenCalled();
  });
});
