import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, screen } from '@testing-library/react';
import TypewriterText from './TypewriterText';

describe('TypewriterText', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not reset displayed text when only onComplete reference changes', () => {
    const onCompleteA = vi.fn();
    const onCompleteB = vi.fn();

    const { rerender, container } = render(
      <TypewriterText text="ab" speed={5} onComplete={onCompleteA} />,
    );

    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(container.textContent).toContain('ab');

    rerender(<TypewriterText text="ab" speed={5} onComplete={onCompleteB} />);

    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(container.textContent).toContain('ab');
    expect(onCompleteA).toHaveBeenCalledTimes(1);
  });

  it('calls onComplete when finished', () => {
    const onComplete = vi.fn();
    render(<TypewriterText text="hi" speed={5} onComplete={onComplete} />);

    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(screen.getByText('hi')).toBeTruthy();
  });
});
