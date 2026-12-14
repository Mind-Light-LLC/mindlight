import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { V8DevelopingCard } from './V8DevelopingCard';

describe('V8DevelopingCard', () => {
  it('renders 3 stages without model leakage and supports Cancel', () => {
    const onCancel = vi.fn();
    render(<V8DevelopingCard promptPreview="Grant Gantt" onCancel={onCancel} />);
    const card = screen.getByTestId('v8-developing-card');
    expect(card.getAttribute('data-stage')).toBe('developing');
    expect(card.textContent).toContain('Developing card');
    expect(card.textContent).toContain('Compiling data');
    expect(card.textContent).toContain('Ensuring output works');
    expect(card.textContent?.toLowerCase()).not.toContain('gemma');
    expect(screen.queryByTestId('v8-developing-explanation')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('renders explanation and in-place error recovery with Retry/Cancel', () => {
    const onRetry = vi.fn(),
      onCancel = vi.fn();
    const { rerender } = render(
      <V8DevelopingCard
        promptPreview="Obligations"
        stage="compiling"
        explanation="Tracks dates."
      />,
    );
    expect(screen.getByTestId('v8-developing-explanation').textContent).toBe('Tracks dates.');
    rerender(
      <V8DevelopingCard
        promptPreview="Obligations"
        stage="verifying"
        explanation="Tracks dates."
        verificationDetail="Verified 4 records."
      />,
    );
    expect(screen.getByTestId('v8-developing-card').textContent).toContain('Verified 4 records.');
    rerender(
      <V8DevelopingCard
        promptPreview="Obligations"
        stage="error"
        explanation="Tracks dates."
        errorMessage="Unavailable."
        onRetry={onRetry}
        onCancel={onCancel}
      />,
    );
    expect(screen.getByTestId('v8-developing-error').getAttribute('role')).toBe('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
