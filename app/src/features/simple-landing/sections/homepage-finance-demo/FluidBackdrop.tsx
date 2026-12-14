import React, { useEffect, useRef } from 'react';

import styles from './fluidBackdrop.module.css';

/**
 * The generative ground behind the workspace stage. A handful of soft light
 * plumes drift on a slow flow field; the cursor drags and swirls the ones near
 * it, and scrolling shears the whole field, so the highlight behind the frame
 * moves with the visitor rather than on a loop they can catch.
 *
 * It is a 2D canvas at a fraction of the section's resolution, blurred INSIDE
 * the canvas at that resolution, so it costs a few hundred gradient fills a
 * second and nothing else. The blur used to be a CSS filter on the element:
 * that made the compositor re-blur a full-screen layer on every frame, which
 * at 2x pixels and 144 Hz was the heaviest thing on the page. The CSS filter
 * survives only as the fallback for a browser whose 2D context cannot blur.
 * The loop is capped at 30 frames a second, which the blur makes
 * indistinguishable from 60. It draws only while the section is on screen and
 * the tab is visible, and under prefers-reduced-motion it paints one still
 * frame and stops.
 */

interface Plume {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hue: readonly [number, number, number];
  alpha: number;
  phase: number;
}

const PLUMES: readonly Omit<Plume, 'vx' | 'vy' | 'phase'>[] = [
  { x: 0.16, y: 0.28, r: 0.42, hue: [34, 197, 94], alpha: 0.4 },
  { x: 0.82, y: 0.72, r: 0.38, hue: [212, 175, 55], alpha: 0.32 },
  { x: 0.5, y: 0.9, r: 0.34, hue: [34, 197, 94], alpha: 0.22 },
  { x: 0.9, y: 0.18, r: 0.3, hue: [148, 178, 210], alpha: 0.12 },
  { x: 0.3, y: 0.68, r: 0.3, hue: [212, 175, 55], alpha: 0.22 },
  { x: 0.62, y: 0.36, r: 0.26, hue: [34, 197, 94], alpha: 0.12 },
];

/** The cursor's own light: brighter, smaller, and it follows the pointer with lag. */
const HIGHLIGHT: Omit<Plume, 'vx' | 'vy' | 'phase'> = {
  x: 0.5,
  y: 0.5,
  r: 0.22,
  hue: [247, 227, 154],
  alpha: 0.36,
};

const GROUND = '#1a1a1a';
const SCALE = 0.25;
const MAX_W = 640;
/** The 28px blur the CSS fallback applies, expressed at the canvas's own scale. */
const BLUR_PX = 28 * SCALE;
/** Thirty frames a second; the plumes drift too slowly for more to show. */
const FRAME_MS = 1000 / 30;

/** Whether this 2D context can blur its own drawing (Safari gained it late). */
export const canBlurInCanvas = (ctx: CanvasRenderingContext2D): boolean => 'filter' in ctx;

const flow = (x: number, y: number, t: number, phase: number): readonly [number, number] => [
  Math.sin(y * 4.1 + t * 0.31 + phase) * 0.7 + Math.cos((x + y) * 2.3 - t * 0.17),
  Math.cos(x * 3.7 - t * 0.23 + phase) * 0.7 + Math.sin((x - y) * 2.9 + t * 0.13),
];

function paint(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  plumes: readonly Plume[],
  blur: boolean,
) {
  ctx.globalCompositeOperation = 'source-over';
  if (blur) ctx.filter = 'none';
  ctx.fillStyle = GROUND;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  if (blur) ctx.filter = `blur(${BLUR_PX}px) saturate(1.15)`;
  const base = Math.max(w, h);
  for (const p of plumes) {
    const cx = p.x * w;
    const cy = p.y * h;
    const rad = p.r * base;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    const [r, gg, b] = p.hue;
    g.addColorStop(0, `rgba(${r}, ${gg}, ${b}, ${p.alpha})`);
    g.addColorStop(0.55, `rgba(${r}, ${gg}, ${b}, ${p.alpha * 0.35})`);
    g.addColorStop(1, `rgba(${r}, ${gg}, ${b}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
}

export default function FluidBackdrop(): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const blur = canBlurInCanvas(ctx);
    // The element-level blur is the fallback only; when the context blurs its
    // own pixels the compositor has nothing left to filter each frame.
    if (blur) canvas.style.filter = 'none';
    const plumes: Plume[] = PLUMES.map((p, i) => ({ ...p, vx: 0, vy: 0, phase: i * 1.7 }));
    const light: Plume = { ...HIGHLIGHT, vx: 0, vy: 0, phase: 0 };
    let w = 0;
    let h = 0;
    let pointer: { x: number; y: number } | null = null;
    let pointerVel = { x: 0, y: 0 };
    let scrollVel = 0;
    let lastScroll = window.scrollY;
    let visible = true;
    let frame = 0;
    let last = performance.now();

    const size = () => {
      const rect = host.getBoundingClientRect();
      w = Math.max(1, Math.round(Math.min(rect.width * SCALE, MAX_W)));
      h = Math.max(1, Math.round((w * rect.height) / Math.max(rect.width, 1)));
      canvas.width = w;
      canvas.height = h;
    };
    size();

    if (reduced) {
      paint(ctx, w, h, [...plumes, light], blur);
      return undefined;
    }

    const step = (now: number) => {
      if (now - last < FRAME_MS) {
        frame = requestAnimationFrame(step);
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const shear = scrollVel * 0.0012;
      for (const p of plumes) {
        const [fx, fy] = flow(p.x, p.y, t, p.phase);
        p.vx += fx * 0.012 * dt;
        p.vy += fy * 0.012 * dt;
        if (pointer) {
          const dx = pointer.x - p.x;
          const dy = pointer.y - p.y;
          const d2 = dx * dx + dy * dy + 0.02;
          // Swirl around the cursor, drag with its motion, and a little pull.
          p.vx += ((-dy * 0.006) / d2 + (pointerVel.x * 0.9) / d2 + dx * 0.002) * dt;
          p.vy += ((dx * 0.006) / d2 + (pointerVel.y * 0.9) / d2 + dy * 0.002) * dt;
        }
        p.vy += shear * (p.x - 0.5) * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -0.25 || p.x > 1.25) p.vx *= -0.6;
        if (p.y < -0.25 || p.y > 1.25) p.vy *= -0.6;
        p.x = Math.min(1.25, Math.max(-0.25, p.x));
        p.y = Math.min(1.25, Math.max(-0.25, p.y));
      }
      if (pointer) {
        light.vx += (pointer.x - light.x) * 0.8 * dt;
        light.vy += (pointer.y - light.y) * 0.8 * dt;
      }
      light.vy -= shear * 0.4 * dt;
      light.vx *= 0.9;
      light.vy *= 0.9;
      light.x += light.vx;
      light.y += light.vy;
      pointerVel = { x: pointerVel.x * 0.85, y: pointerVel.y * 0.85 };
      scrollVel *= 0.85;
      paint(ctx, w, h, [...plumes, light], blur);
      frame = visible && !document.hidden ? requestAnimationFrame(step) : 0;
    };

    const start = () => {
      if (frame === 0 && visible && !document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(step);
      }
    };

    const onPointer = (event: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      const next = {
        x: (event.clientX - rect.left) / Math.max(rect.width, 1),
        y: (event.clientY - rect.top) / Math.max(rect.height, 1),
      };
      if (pointer) pointerVel = { x: next.x - pointer.x, y: next.y - pointer.y };
      pointer = next;
    };
    const onScroll = () => {
      scrollVel = window.scrollY - lastScroll;
      lastScroll = window.scrollY;
    };
    const onVisibility = () => start();

    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(
            (entries) => {
              visible = entries.some((e) => e.isIntersecting);
              start();
            },
            { threshold: 0.05 },
          );
    observer?.observe(host);
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', size);
    document.addEventListener('visibilitychange', onVisibility);
    start();

    return () => {
      if (frame) cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', size);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} className={styles.backdrop} aria-hidden="true" />;
}
