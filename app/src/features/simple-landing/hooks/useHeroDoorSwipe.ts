import { useCallback, useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { NavigateFunction } from 'react-router';

/** The sign-in route the app already serves (see dashboardAndAuthRoutes). */
export const WORKSPACE_SIGN_IN_PATH = '/login';

/**
 * The hero's horizontal workspace door, opened by pulling the hero to the left
 * (Giving Map door retired per D-2026-11-13a).
 */
export type HeroDoor = 'workspace';

export const HERO_DOOR_PATHS: Record<HeroDoor, string> = {
  workspace: WORKSPACE_SIGN_IN_PATH,
};

const TOP_GUARD_PX = 80;
// A gesture still streaming wheel events when the page mounts belongs to the
// page before it. The door arms only once the wheel has been quiet this long.
const ARM_QUIET_MS = 350;
const WHEEL_SETTLE_MS = 140;
const AXIS_LOCK_PX = 10;
const TOUCH_HORIZONTAL_RATIO = 1.2;
const FLICK_PX_PER_MS = 0.5;
const FLICK_MIN_PX = 40;
const COMMIT_MS = 260;
const SPRING_MS = 320;
const EASE = 'cubic-bezier(0.22, 0.8, 0.24, 1)';

/** How far the hero must travel to open a door: 28% of the width, at most 220px. */
const commitDistance = () => Math.min(220, window.innerWidth * 0.28);
const doorFor = (offset: number): HeroDoor | null => (offset < 0 ? 'workspace' : null);

interface HeroDoorSwipeOptions {
  navigate: NavigateFunction;
  /** The element that follows the gesture (the hero). */
  stageRef: RefObject<HTMLElement | null>;
  /** The layer revealed behind it; receives `data-door` and `--door-progress`. */
  backdropRef: RefObject<HTMLElement | null>;
  reducedMotion: boolean;
}

/**
 * Drives both hero doors from one gesture stream, so the two directions can
 * never fight over the hero's transform. The hero tracks the finger (or the
 * trackpad) 1:1; on release it either slides the rest of the way off and the
 * route changes under a view transition, or springs back. Returns `openDoor`
 * so the visible edge tabs play the same transition as the gesture.
 */
export function useHeroDoorSwipe({
  navigate,
  stageRef,
  backdropRef,
  reducedMotion,
}: HeroDoorSwipeOptions): { openDoor: (door: HeroDoor) => void } {
  const firingRef = useRef(false);

  const paint = useCallback(
    (offset: number, durationMs = 0) => {
      const stage = stageRef.current;
      if (stage) {
        stage.style.transition = durationMs ? `transform ${durationMs}ms ${EASE}` : 'none';
        stage.style.transform = offset ? `translate3d(${offset}px, 0, 0)` : '';
        stage.style.willChange = offset ? 'transform' : '';
      }
      const backdrop = backdropRef.current;
      if (backdrop) {
        const door = doorFor(offset);
        if (door) backdrop.dataset.door = door;
        const progress = Math.min(1, Math.abs(offset) / commitDistance());
        backdrop.style.transition = durationMs ? `opacity ${durationMs}ms ${EASE}` : 'none';
        backdrop.style.setProperty('--door-progress', String(progress));
      }
    },
    [stageRef, backdropRef],
  );

  const openDoor = useCallback(
    (door: HeroDoor) => {
      if (firingRef.current) return;
      firingRef.current = true;
      const to = HERO_DOOR_PATHS[door];
      if (reducedMotion) {
        navigate(to);
        return;
      }
      paint(-window.innerWidth, COMMIT_MS);
      window.setTimeout(() => navigate(to, { viewTransition: true }), COMMIT_MS);
    },
    [navigate, paint, reducedMotion],
  );

  useEffect(() => {
    let offset = 0;
    let armed = false;
    let armTimer = 0;
    let settleTimer = 0;
    const nearTop = () => window.scrollY <= TOP_GUARD_PX;
    const armAfterQuiet = () => {
      armed = false;
      window.clearTimeout(armTimer);
      armTimer = window.setTimeout(() => {
        armed = true;
      }, ARM_QUIET_MS);
    };
    const move = (next: number) => {
      const width = window.innerWidth;
      offset = Math.max(-width, Math.min(0, next));
      paint(offset);
    };
    const release = (flick = false) => {
      window.clearTimeout(settleTimer);
      const door = doorFor(offset);
      const far = Math.abs(offset) >= commitDistance();
      const flung = flick && Math.abs(offset) >= FLICK_MIN_PX;
      offset = 0;
      if (door && (far || flung)) {
        openDoor(door);
        return;
      }
      paint(0, SPRING_MS);
    };

    armAfterQuiet();

    const onWheel = (event: WheelEvent) => {
      if (firingRef.current) {
        event.preventDefault();
        return;
      }
      if (!armed) {
        armAfterQuiet();
        return;
      }
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      if (offset === 0 && (!horizontal || !nearTop())) return;
      event.preventDefault();
      // Wheel deltas run opposite to the finger: content pulled right is a
      // negative deltaX.
      move(offset - event.deltaX);
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        release();
        // Momentum after the release must not start a second pull.
        armAfterQuiet();
      }, WHEEL_SETTLE_MS);
    };

    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastT = 0;
    let velocity = 0;
    let axis: 'x' | 'y' | null = null;
    let tracking = false;
    const onTouchStart = (event: TouchEvent) => {
      tracking = !firingRef.current && nearTop() && event.touches.length === 1;
      if (!tracking) return;
      startX = lastX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
      lastT = event.timeStamp;
      velocity = 0;
      axis = null;
    };
    const onTouchMove = (event: TouchEvent) => {
      if (!tracking || event.touches.length === 0) return;
      const x = event.touches[0].clientX;
      const dx = x - startX;
      const dy = event.touches[0].clientY - startY;
      if (axis === null) {
        if (Math.abs(dx) < AXIS_LOCK_PX && Math.abs(dy) < AXIS_LOCK_PX) return;
        axis = Math.abs(dx) > Math.abs(dy) * TOUCH_HORIZONTAL_RATIO ? 'x' : 'y';
      }
      if (axis === 'y') {
        tracking = false;
        return;
      }
      event.preventDefault();
      const dt = event.timeStamp - lastT;
      if (dt > 0) velocity = (x - lastX) / dt;
      lastX = x;
      lastT = event.timeStamp;
      move(dx);
    };
    const onTouchEnd = () => {
      if (!tracking) return;
      tracking = false;
      if (axis !== 'x') return;
      // A flick only counts toward the door the hero is already moving to.
      const sameWay = Math.sign(velocity) === Math.sign(offset);
      release(sameWay && Math.abs(velocity) >= FLICK_PX_PER_MS);
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('touchcancel', onTouchEnd);
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.clearTimeout(armTimer);
      window.clearTimeout(settleTimer);
    };
  }, [openDoor, paint]);

  return { openDoor };
}
