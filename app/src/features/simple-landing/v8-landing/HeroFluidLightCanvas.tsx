import React, { useEffect, useRef } from 'react';

interface SpringNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  stiffness: number;
  damping: number;
  radius: number;
  alpha: number;
}

function parseRgb(rgb: string): [number, number, number] {
  const parts = rgb.split(',').map((n) => Number(n.trim()));
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    return [parts[0], parts[1], parts[2]];
  }
  return [212, 175, 55];
}

export interface HeroFluidLightCanvasProps {
  accentRgb: string;
  reducedMotion: boolean;
  hostRef: React.RefObject<HTMLElement | null>;
}

export function HeroFluidLightCanvas({
  accentRgb,
  reducedMotion,
  hostRef,
}: HeroFluidLightCanvasProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetRgbRef = useRef<[number, number, number]>(parseRgb(accentRgb));

  useEffect(() => {
    targetRgbRef.current = parseRgb(accentRgb);
  }, [accentRgb]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host || reducedMotion) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let width = host.clientWidth || 1280;
    let height = host.clientHeight || 800;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = host.clientWidth || 1280;
      height = host.clientHeight || 800;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const target = { x: width * 0.5, y: height * 0.36, active: false };
    const currentRgb: [number, number, number] = [...targetRgbRef.current];

    // Chained damped-spring fluid nodes for organic delayed liquid motion
    const nodes: SpringNode[] = [
      {
        x: target.x,
        y: target.y,
        vx: 0,
        vy: 0,
        stiffness: 0.055,
        damping: 0.78,
        radius: 260,
        alpha: 0.3,
      },
      {
        x: target.x,
        y: target.y,
        vx: 0,
        vy: 0,
        stiffness: 0.036,
        damping: 0.8,
        radius: 195,
        alpha: 0.24,
      },
      {
        x: target.x,
        y: target.y,
        vx: 0,
        vy: 0,
        stiffness: 0.024,
        damping: 0.82,
        radius: 145,
        alpha: 0.18,
      },
    ];

    const onPointerMove = (e: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      target.x = e.clientX - rect.left;
      target.y = e.clientY - rect.top;
      target.active = true;
    };

    const onPointerLeave = () => {
      target.active = false;
    };

    host.addEventListener('pointermove', onPointerMove, { passive: true });
    host.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('resize', resize, { passive: true });

    let rafId = 0;
    const tick = () => {
      // Smoothly interpolate fluid color toward active discipline accent
      const tr = targetRgbRef.current;
      currentRgb[0] += (tr[0] - currentRgb[0]) * 0.06;
      currentRgb[1] += (tr[1] - currentRgb[1]) * 0.06;
      currentRgb[2] += (tr[2] - currentRgb[2]) * 0.06;

      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';

      const r = Math.round(currentRgb[0]);
      const g = Math.round(currentRgb[1]);
      const b = Math.round(currentRgb[2]);

      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        const leaderX = i === 0 ? target.x : nodes[i - 1].x;
        const leaderY = i === 0 ? target.y : nodes[i - 1].y;

        node.vx = (node.vx + (leaderX - node.x) * node.stiffness) * node.damping;
        node.vy = (node.vy + (leaderY - node.y) * node.stiffness) * node.damping;
        node.x += node.vx;
        node.y += node.vy;

        const speed = Math.hypot(node.vx, node.vy);
        const stretch = Math.min(1.42, 1 + speed * 0.014);
        const squash = 1 / Math.sqrt(stretch);
        const angle = speed > 0.35 ? Math.atan2(node.vy, node.vx) : 0;

        ctx.save();
        ctx.translate(node.x, node.y);
        ctx.rotate(angle);
        ctx.scale(stretch, squash);

        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, node.radius);
        const boost = target.active ? 1.15 : 0.85;
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(node.alpha * boost).toFixed(3)})`);
        grad.addColorStop(
          0.45,
          `rgba(${r}, ${g}, ${b}, ${(node.alpha * 0.38 * boost).toFixed(3)})`,
        );
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, node.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.globalCompositeOperation = 'source-over';
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('resize', resize);
    };
  }, [hostRef, reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="hero-fluid-canvas"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        zIndex: 0,
        pointerEvents: 'none',
      }}
    />
  );
}
