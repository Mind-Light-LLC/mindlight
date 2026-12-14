/**
 * wireMarks: the status marks wireframes use to say done, not yet, current,
 * and a rising row of bars. Split from wireKit to keep both files small.
 */
import { motion } from 'framer-motion';
import { EASE, OK, WIRE, useTone } from './tone';

/** A round checkmark: done. Green by default, or the item's accent. */
export const Check = ({ accent: inAccent }: { accent?: boolean }) => {
  const { accent } = useTone();
  const colour = inAccent ? accent : OK;
  return (
    <span
      style={{
        width: 14,
        height: 14,
        flex: 'none',
        borderRadius: '50%',
        border: `1.5px solid ${colour}`,
        display: 'grid',
        placeItems: 'center',
      }}
    >
      <span
        style={{
          width: 5,
          height: 3,
          borderLeft: `1.5px solid ${colour}`,
          borderBottom: `1.5px solid ${colour}`,
          transform: 'rotate(-45deg) translate(0.5px, -0.5px)',
        }}
      />
    </span>
  );
};

/** An open ring: not done yet. `now` marks the current step. */
export const Ring = ({ now }: { now?: boolean }) => {
  const { accent, glow } = useTone();
  return (
    <span
      style={{
        width: 14,
        height: 14,
        flex: 'none',
        borderRadius: '50%',
        border: `1.5px solid ${now ? accent : WIRE}`,
        boxShadow: now ? `0 0 0 3px ${glow}` : undefined,
      }}
    />
  );
};

export const Dot = ({
  colour,
  size = 8,
  opacity = 1,
}: {
  colour?: string;
  size?: number;
  opacity?: number;
}) => {
  const { accent } = useTone();
  return (
    <span
      style={{
        width: size,
        height: size,
        flex: 'none',
        borderRadius: '50%',
        background: colour ?? accent,
        opacity,
      }}
    />
  );
};

/** A row of vertical bars rising from the baseline, the last one emphasised. */
export const Bars = ({ heights, height = 40 }: { heights: number[]; height?: number }) => {
  const { accent, still } = useTone();
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height }}>
      {heights.map((h, i) => (
        <motion.span
          key={i}
          initial={still ? false : { scaleY: 0 }}
          animate={{ scaleY: 1 }}
          transition={
            still ? { duration: 0 } : { duration: 0.5, ease: EASE, delay: 0.2 + i * 0.03 }
          }
          style={{
            flex: 1,
            height: `${h}%`,
            borderRadius: 2,
            background: accent,
            opacity: i === heights.length - 1 ? 0.9 : 0.35,
            transformOrigin: 'bottom',
          }}
        />
      ))}
    </div>
  );
};
