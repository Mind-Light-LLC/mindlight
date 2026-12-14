import React, { useEffect, useRef } from 'react';
import { motion, useAnimationControls } from 'framer-motion';

import { badgePop } from '@styles/motionTokens';

/** True when a count moved upward; the only change worth a pop. */
export function shouldPop(previous: number, next: number): boolean {
  return next > previous;
}

export interface AnimatedBadgeProps {
  count: number;
  className?: string;
  style?: React.CSSProperties;
  'data-testid'?: string;
}

/**
 * A count badge that springs with a small overshoot when the count INCREASES.
 * Decreases and re-renders with the same value render statically, so the pop
 * always means "something new needs you", never "React ran again". No pop on
 * mount either: the initial count is old news by the time it is on screen.
 * Reduced motion is handled by the dashboard-level MotionConfig.
 */
export function AnimatedBadge({
  count,
  className,
  style,
  'data-testid': testId,
}: AnimatedBadgeProps) {
  const controls = useAnimationControls();
  const previous = useRef(count);

  useEffect(() => {
    if (shouldPop(previous.current, count)) {
      controls.start({ scale: badgePop.keyframes.scale, transition: badgePop.transition });
    }
    previous.current = count;
  }, [count, controls]);

  return (
    <motion.span animate={controls} className={className} style={style} data-testid={testId}>
      {count}
    </motion.span>
  );
}
