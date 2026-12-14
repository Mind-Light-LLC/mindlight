/**
 * wireKit: the small set of shapes every nav preview wireframe is drawn from.
 *
 * Wireframes are shapes and short labels only. Never a number that reads as a
 * metric and never an organization name, so a preview gives a feel for the
 * page without claiming anything about anyone's data.
 *
 * Entrance motion is staggered by an index `i`. Under prefers-reduced-motion
 * (`still`) every shape renders in its final state and ambient loops stop.
 */
import { motion } from 'framer-motion';
import { type CSSProperties, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { EASE, GOLD, INK_3, WIRE, useTone } from './tone';

const delayOf = (i: number) => 0.08 + i * 0.055;

/** Rises into place; wraps any block that should enter in sequence. */
export const Rise = ({
  i = 0,
  style,
  children,
}: {
  i?: number;
  style?: CSSProperties;
  children: ReactNode;
}) => {
  const { still } = useTone();
  return (
    <motion.div
      initial={still ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={still ? { duration: 0 } : { duration: 0.45, ease: EASE, delay: delayOf(i) }}
      style={style}
    >
      {children}
    </motion.div>
  );
};

/** A rounded line that grows from the left. `title` is a heavier text line. */
export const Bar = ({
  w,
  i = 0,
  kind = 'line',
}: {
  w: number;
  i?: number;
  kind?: 'line' | 'title' | 'accent';
}) => {
  const { accent, still } = useTone();
  const background =
    kind === 'accent' ? accent : kind === 'title' ? 'rgba(255,255,255,0.28)' : WIRE;
  return (
    <motion.div
      initial={still ? false : { scaleX: 0 }}
      animate={{ scaleX: 1 }}
      transition={
        still ? { duration: 0 } : { duration: 0.55, ease: EASE, delay: delayOf(i) + 0.04 }
      }
      style={{
        width: `${w}%`,
        flex: 'none',
        height: kind === 'title' ? 8 : 6,
        borderRadius: 6,
        background,
        opacity: kind === 'accent' ? 0.7 : 1,
        transformOrigin: 'left',
      }}
    />
  );
};

export const Card = ({
  dashed,
  gap = 6,
  children,
}: {
  dashed?: boolean;
  gap?: number;
  children: ReactNode;
}) => (
  <div
    style={{
      display: 'flex',
      flexDirection: 'column',
      gap,
      padding: 9,
      borderRadius: 10,
      background: 'rgba(255,255,255,0.04)',
      border: dashed ? '1px dashed rgba(212,175,55,0.45)' : '1px solid rgba(255,255,255,0.08)',
    }}
  >
    {children}
  </div>
);

export const Row = ({
  top,
  end,
  gap = 7,
  children,
}: {
  top?: boolean;
  end?: boolean;
  gap?: number;
  children: ReactNode;
}) => (
  <div
    style={{
      display: 'flex',
      alignItems: top ? 'flex-start' : 'center',
      justifyContent: end ? 'flex-end' : undefined,
      gap,
    }}
  >
    {children}
  </div>
);

/** Fills the rest of a Row with a stack of bars. */
export const Grow = ({ children }: { children: ReactNode }) => (
  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
    {children}
  </div>
);

export const Spacer = () => <span style={{ flex: 1 }} />;

/** An uppercase caption. `tight` drops the tracking for narrow columns. */
export const Lbl = ({ tight, children }: { tight?: boolean; children: ReactNode }) => (
  <span
    style={{
      fontSize: tight ? '0.5rem' : '0.56rem',
      fontWeight: 700,
      letterSpacing: tight ? '0.03em' : '0.12em',
      textTransform: 'uppercase',
      color: INK_3,
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    }}
  >
    {children}
  </span>
);

export const Mini = ({ children }: { children: ReactNode }) => (
  <span
    style={{
      fontSize: '0.66rem',
      fontWeight: 600,
      color: 'rgba(255,255,255,0.62)',
      whiteSpace: 'nowrap',
    }}
  >
    {children}
  </span>
);

/** A button-shaped pill. `go` is the gold primary action. */
export const Pill = ({ go, children }: { go?: boolean; children: ReactNode }) => (
  <span
    style={{
      fontSize: '0.6rem',
      fontWeight: 700,
      letterSpacing: '0.04em',
      padding: '4px 9px',
      borderRadius: 999,
      whiteSpace: 'nowrap',
      border: `1px solid ${go ? GOLD : 'rgba(255,255,255,0.14)'}`,
      color: go ? GOLD : 'rgba(255,255,255,0.62)',
      background: go ? 'rgba(212,175,55,0.12)' : 'transparent',
    }}
  >
    {children}
  </span>
);

/** A small uppercase status chip in the item's accent. */
export const Chip = ({ children }: { children: ReactNode }) => {
  const { accent, glow } = useTone();
  return (
    <span
      style={{
        marginLeft: 'auto',
        fontSize: '0.58rem',
        fontWeight: 700,
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        padding: '3px 7px',
        borderRadius: 999,
        color: accent,
        background: glow,
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </span>
  );
};

/** A rounded tile holding a line icon in the accent colour. */
export const IconTile = ({ icon: Icon, size = 26 }: { icon: LucideIcon; size?: number }) => {
  const { accent, glow } = useTone();
  const large = size > 30;
  return (
    <span
      style={{
        width: size,
        height: size,
        flex: 'none',
        borderRadius: large ? 14 : 7,
        display: 'grid',
        placeItems: 'center',
        background: glow,
        color: accent,
        border: large ? `1px solid ${accent}` : undefined,
      }}
    >
      <Icon size={Math.round(size * 0.52)} strokeWidth={2.1} />
    </span>
  );
};

/** The preview's title row: icon, the item's label, and a status chip. */
export const WireHead = ({
  icon,
  label,
  chip,
}: {
  icon: LucideIcon;
  label: string;
  chip: string;
}) => (
  <Rise i={0}>
    <Row gap={8}>
      <IconTile icon={icon} />
      <span
        style={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.04em', color: '#fff' }}
      >
        {label}
      </span>
      <Chip>{chip}</Chip>
    </Row>
  </Rise>
);
