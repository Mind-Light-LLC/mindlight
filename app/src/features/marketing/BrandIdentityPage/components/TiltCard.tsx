import React, { useRef, type CSSProperties, type ReactNode } from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionStyle,
} from 'framer-motion';

export interface TiltCardProps {
  children: ReactNode;
  /** Max rotation in degrees at the corners. */
  intensity?: number;
  /** Show a moving light glare that follows the pointer. */
  glare?: boolean;
  style?: CSSProperties;
  className?: string;
}

const SPRING = { stiffness: 220, damping: 18, mass: 0.6 };

/**
 * 3D tilt-on-pointer card. The whole surface rotates in perspective toward the
 * cursor and springs back on leave. Honors prefers-reduced-motion by rendering
 * a plain, static card. All motion hooks run unconditionally, before any return.
 */
const TiltCard = ({ children, intensity = 10, glare = false, style, className }: TiltCardProps) => {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);

  // Pointer position normalised to -0.5..0.5 across the card.
  const px = useMotionValue(0);
  const py = useMotionValue(0);

  const rotateX = useSpring(useTransform(py, [-0.5, 0.5], [intensity, -intensity]), SPRING);
  const rotateY = useSpring(useTransform(px, [-0.5, 0.5], [-intensity, intensity]), SPRING);
  const glareX = useTransform(px, [-0.5, 0.5], [0, 100]);
  const glareY = useTransform(py, [-0.5, 0.5], [0, 100]);
  const glareBg = useMotionTemplate`radial-gradient(circle at ${glareX}% ${glareY}%, rgba(255,255,255,0.55), transparent 45%)`;

  if (reduce) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    px.set((e.clientX - rect.left) / rect.width - 0.5);
    py.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const reset = () => {
    px.set(0);
    py.set(0);
  };

  const motionStyle: MotionStyle = {
    ...style,
    rotateX,
    rotateY,
    transformStyle: 'preserve-3d',
    transformPerspective: 900,
  };

  return (
    <motion.div
      ref={ref}
      className={className}
      onPointerMove={handleMove}
      onPointerLeave={reset}
      whileHover={{ scale: 1.015 }}
      transition={{ scale: { duration: 0.3 } }}
      style={motionStyle}
    >
      {children}
      {glare && (
        <motion.span
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 'inherit',
            pointerEvents: 'none',
            background: glareBg,
            mixBlendMode: 'soft-light',
          }}
        />
      )}
    </motion.div>
  );
};

export default TiltCard;
