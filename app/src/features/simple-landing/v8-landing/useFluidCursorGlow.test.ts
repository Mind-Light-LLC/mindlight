import { fireEvent, render, screen } from '@testing-library/react';
import React, { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useFluidCursorGlow } from './useFluidCursorGlow';

function GlowHarness({ reducedMotion }: { reducedMotion: boolean }) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const handlers = useFluidCursorGlow(stageRef, reducedMotion);
  return React.createElement('div', {
    ref: stageRef,
    'data-testid': 'glow-stage',
    ...handlers,
  });
}

describe('useFluidCursorGlow', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('updates cursor light CSS variables smoothly on pointer move and pointer leave', () => {
    let rafCallback: FrameRequestCallback | null = null;
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallback = cb;
      return 42;
    });

    const { unmount } = render(React.createElement(GlowHarness, { reducedMotion: false }));
    const stage = screen.getByTestId('glow-stage');

    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 1000,
      height: 500,
      right: 1000,
      bottom: 500,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    fireEvent(
      stage,
      new MouseEvent('pointermove', {
        bubbles: true,
        clientX: 800,
        clientY: 100,
      }),
    );
    expect(rafCallback).not.toBeNull();
    rafCallback?.(16);

    expect(stage.style.getPropertyValue('--cursor-x')).not.toBe('');
    expect(stage.style.getPropertyValue('--cursor-y')).not.toBe('');
    expect(stage.style.getPropertyValue('--beam-angle')).toContain('deg');
    expect(stage.style.getPropertyValue('--beam-boost')).not.toBe('');

    const movedX = parseFloat(stage.style.getPropertyValue('--cursor-x'));
    expect(movedX).toBeGreaterThan(50);

    fireEvent.pointerLeave(stage);
    rafCallback?.(32);
    expect(stage.style.getPropertyValue('--beam-boost')).not.toBe('');

    unmount();
    expect(cancelSpy).toHaveBeenCalledWith(42);
  });

  it('does not schedule animation frames when reducedMotion is true', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame');
    render(React.createElement(GlowHarness, { reducedMotion: true }));
    const stage = screen.getByTestId('glow-stage');

    fireEvent.pointerMove(stage, { clientX: 250, clientY: 150 });
    expect(rafSpy).not.toHaveBeenCalled();
    expect(stage.style.getPropertyValue('--cursor-x')).toBe('');
  });
});
