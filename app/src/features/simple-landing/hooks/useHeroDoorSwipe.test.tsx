import { act, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useHeroDoorSwipe } from './useHeroDoorSwipe';

function Harness({ reducedMotion = false }: { reducedMotion?: boolean }): JSX.Element {
  const navigate = useNavigate();
  const location = useLocation();
  const stageRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const { openDoor } = useHeroDoorSwipe({ navigate, stageRef, backdropRef, reducedMotion });
  return (
    <>
      <div ref={backdropRef} data-testid="backdrop" />
      <div ref={stageRef} data-testid="stage" />
      <button type="button" onClick={() => openDoor('workspace')}>
        workspace tab
      </button>
      <output data-testid="location">{location.pathname}</output>
    </>
  );
}

const renderHarness = (props: { reducedMotion?: boolean } = {}) =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <Harness {...props} />
    </MemoryRouter>,
  );

const setScrollY = (value: number) => {
  Object.defineProperty(window, 'scrollY', { configurable: true, value });
};
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const wheel = (deltaX: number, deltaY = 0) => fireEvent.wheel(window, { deltaX, deltaY });
const location = () => screen.getByTestId('location').textContent;
const touch = (x: number, y = 20) => ({ touches: [{ clientX: x, clientY: y }] });

beforeEach(() => {
  vi.useFakeTimers();
  setScrollY(0);
});
afterEach(() => {
  vi.useRealTimers();
  setScrollY(0);
});

describe('useHeroDoorSwipe', () => {
  it('keeps the retired Giving Map direction clamped at 0', () => {
    renderHarness();
    advance(400);

    wheel(-120, 5);
    wheel(-120, 5);
    advance(500);

    expect(location()).toBe('/');
    expect(screen.getByTestId('stage').style.transform).toBe('');
  });

  it('springs back instead of navigating on a short pull toward workspace', () => {
    renderHarness();
    advance(400);

    wheel(60);
    advance(500);

    expect(location()).toBe('/');
    expect(screen.getByTestId('stage').style.transform).toBe('');
  });

  it('opens the workspace when pulled left past the threshold', () => {
    renderHarness();
    advance(400);

    wheel(150);
    wheel(150);
    advance(500);

    expect(location()).toBe('/login');
  });

  it('ignores a gesture already streaming when the page mounts', () => {
    renderHarness();

    for (let i = 0; i < 20; i += 1) {
      wheel(40);
      advance(16);
    }
    advance(500);

    expect(location()).toBe('/');
    expect(screen.getByTestId('stage').style.transform).toBe('');
  });

  it('ignores wheel gestures away from the top of the page', () => {
    setScrollY(81);
    renderHarness();
    advance(400);

    wheel(300);
    advance(500);

    expect(location()).toBe('/');
  });

  it('follows a left touch drag and opens the workspace on release past the threshold', () => {
    renderHarness();

    fireEvent.touchStart(window, touch(320));
    fireEvent.touchMove(window, touch(180, 25));
    fireEvent.touchMove(window, touch(30, 25));
    expect(location()).toBe('/');
    fireEvent.touchEnd(window);
    advance(300);

    expect(location()).toBe('/login');
  });

  it('lets a vertical touch scroll through untouched', () => {
    renderHarness();

    fireEvent.touchStart(window, touch(10, 20));
    fireEvent.touchMove(window, touch(30, 200));
    fireEvent.touchEnd(window);
    advance(500);

    expect(location()).toBe('/');
    expect(screen.getByTestId('stage').style.transform).toBe('');
  });

  it('plays the same transition when the edge tab opens the workspace door', () => {
    renderHarness();

    fireEvent.click(screen.getByText('workspace tab'));
    expect(location()).toBe('/');
    advance(300);

    expect(location()).toBe('/login');
  });

  it('navigates at once under reduced motion', () => {
    renderHarness({ reducedMotion: true });

    fireEvent.click(screen.getByText('workspace tab'));

    expect(location()).toBe('/login');
  });
});
