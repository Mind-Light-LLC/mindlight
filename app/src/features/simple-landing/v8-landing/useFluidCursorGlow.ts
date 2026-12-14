import { useEffect, useRef, type PointerEvent, type RefObject } from 'react';

export function useFluidCursorGlow(
  targetRef: RefObject<HTMLElement | null>,
  reducedMotion: boolean,
): {
  onPointerMove: (event: PointerEvent<HTMLElement>) => void;
  onPointerLeave: () => void;
} {
  const target = useRef({ x: 50, y: 38, active: false });
  const current = useRef({ x: 50, y: 38, angle: 18, boost: 0.9 });

  useEffect(() => {
    if (reducedMotion) return undefined;
    let rafId = 0;
    const tick = () => {
      const el = targetRef.current;
      if (el) {
        const tgt = target.current;
        const cur = current.current;
        const dx = tgt.x - cur.x;
        const dy = tgt.y - cur.y;
        cur.x += dx * 0.085;
        cur.y += dy * 0.085;
        const nextAngle = ((cur.x - 50) / 50) * 44 + 18 + Math.max(-18, Math.min(18, dx * 0.7));
        cur.angle += (nextAngle - cur.angle) * 0.1;
        cur.boost += ((tgt.active ? 1.35 : 0.85) - cur.boost) * 0.08;
        el.style.setProperty('--cursor-x', `${cur.x.toFixed(2)}%`);
        el.style.setProperty('--cursor-y', `${cur.y.toFixed(2)}%`);
        el.style.setProperty('--beam-angle', `${cur.angle.toFixed(1)}deg`);
        el.style.setProperty('--beam-boost', cur.boost.toFixed(3));
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [reducedMotion, targetRef]);

  return {
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (reducedMotion || !targetRef.current) return;
      const rect = targetRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      target.current = {
        x: Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100)),
        y: Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100)),
        active: true,
      };
    },
    onPointerLeave: () => {
      target.current = { x: 50, y: 42, active: false };
    },
  };
}
