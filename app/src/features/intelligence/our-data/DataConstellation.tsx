/**
 * 3D rotating data constellation canvas animation.
 */
import React, { useRef, useEffect } from 'react';
import { DATA_SOURCES } from './constants';

const DataConstellation = () => {
  const canvasRef = useRef(null);
  const animRef = useRef(null);
  const mouseRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');

    const resize = () => {
      canvas.width = canvas.offsetWidth * 2;
      canvas.height = canvas.offsetHeight * 2;
      ctx.scale(2, 2);
    };
    resize();
    window.addEventListener('resize', resize);

    const W = () => canvas.offsetWidth;
    const H = () => canvas.offsetHeight;

    const _colors = DATA_SOURCES.map((s) => s.color);
    const labels = DATA_SOURCES.map((s) => s.category.split(' ')[0]);
    const totalSources = DATA_SOURCES.reduce((sum, cat) => sum + cat.sources.length, 0);

    // Create satellite nodes
    const nodes = [];
    DATA_SOURCES.forEach((cat, catIdx) => {
      const angle = (catIdx / DATA_SOURCES.length) * Math.PI * 2;
      nodes.push({
        baseX: Math.cos(angle) * 120,
        baseY: Math.sin(angle) * 80,
        baseZ: Math.sin(angle * 0.7) * 40,
        radius: 8,
        color: cat.color,
        label: labels[catIdx],
        isCategory: true,
        catIdx,
        speed: 0.3 + Math.random() * 0.2,
      });
      cat.sources.forEach((src, srcIdx) => {
        const subAngle = angle + (srcIdx - cat.sources.length / 2) * 0.4;
        const dist = 140 + srcIdx * 25;
        nodes.push({
          baseX: Math.cos(subAngle) * dist,
          baseY: Math.sin(subAngle) * (dist * 0.6),
          baseZ: Math.sin(subAngle * 1.3) * 50,
          radius: 3,
          color: cat.color,
          label: null,
          isCategory: false,
          catIdx,
          parentIdx: catIdx,
          speed: 0.4 + Math.random() * 0.3,
        });
      });
    });

    let t = 0;

    const draw = () => {
      ctx.clearRect(0, 0, W(), H());
      t += 0.003;
      const cx = W() / 2;
      const cy = H() / 2;
      const mx = (mouseRef.current.x - cx) / cx;
      const my = (mouseRef.current.y - cy) / cy;

      const projected = nodes
        .map((n, i) => {
          const rotY = t * n.speed + mx * 0.3;
          const rotX = my * 0.2;
          const x1 = n.baseX * Math.cos(rotY) - n.baseZ * Math.sin(rotY);
          const z1 = n.baseX * Math.sin(rotY) + n.baseZ * Math.cos(rotY);
          const y1 = n.baseY * Math.cos(rotX) - z1 * Math.sin(rotX);
          const z2 = n.baseY * Math.sin(rotX) + z1 * Math.cos(rotX);
          const perspective = 400 / (400 + z2);
          return {
            x: cx + x1 * perspective,
            y: cy + y1 * perspective,
            z: z2,
            scale: perspective,
            ...n,
            idx: i,
          };
        })
        .sort((a, b) => a.z - b.z);

      // Draw connections
      projected.forEach((node) => {
        if (!node.isCategory && node.parentIdx !== undefined) {
          const parent = projected.find((p) => p.isCategory && p.catIdx === node.parentIdx);
          if (parent) {
            ctx.beginPath();
            ctx.moveTo(parent.x, parent.y);
            ctx.lineTo(node.x, node.y);
            ctx.strokeStyle = `${node.color}15`;
            ctx.lineWidth = 0.5;
            ctx.stroke();
          }
        }
      });

      // Draw nodes
      projected.forEach((node) => {
        const alpha = Math.max(0.2, Math.min(1, node.scale));
        const r = node.radius * node.scale;
        if (node.isCategory) {
          const grad = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, r * 4);
          grad.addColorStop(0, `${node.color}30`);
          grad.addColorStop(1, 'transparent');
          ctx.beginPath();
          ctx.arc(node.x, node.y, r * 4, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
        ctx.fillStyle = node.isCategory
          ? node.color
          : `${node.color}${Math.round(alpha * 99)
              .toString(16)
              .padStart(2, '0')}`;
        ctx.fill();
        if (node.isCategory && node.scale > 0.7) {
          ctx.font = `${Math.round(9 * node.scale)}px "Manrope", sans-serif`;
          ctx.fillStyle = `rgba(255,255,255,${alpha * 0.7})`;
          ctx.textAlign = 'center';
          ctx.fillText(node.label, node.x, node.y + r + 14);
        }
      });

      ctx.font = '10px "Manrope", sans-serif';
      ctx.fillStyle = 'rgba(212, 175, 55, 0.4)';
      ctx.textAlign = 'center';
      ctx.fillText(`${totalSources} SOURCES`, cx, cy + 4);
      animRef.current = requestAnimationFrame(draw);
    };
    draw();

    const handleMouse = (e) => {
      const rect = canvas.getBoundingClientRect();
      mouseRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    canvas.addEventListener('mousemove', handleMouse);

    return () => {
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('mousemove', handleMouse);
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, []);

  return (
    <div style={{ position: 'relative', width: '100%', height: '350px', marginBottom: '1rem' }}>
      <canvas ref={canvasRef} style={{ width: '100%', height: '100%', cursor: 'crosshair' }} />
      <div
        style={{
          position: 'absolute',
          bottom: '1rem',
          right: '1.5rem',
          fontSize: '0.6rem',
          color: '#555',
          letterSpacing: '1px',
        }}
      >
        MOVE MOUSE TO EXPLORE
      </div>
    </div>
  );
};

export default DataConstellation;
