import type { CSSProperties, MouseEventHandler } from 'react';
import { motion } from 'framer-motion';
import { OrgLogo } from '@components/ui';

export interface MarkerPinProps {
  color: string;
  initials: string;
  logoUrl?: string;
  selected?: boolean;
  pulsing?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  style?: CSSProperties;
  ariaLabel: string;
}

/** Visual match for discovery map pins — marketing-only, no Mapbox host. */
const MarkerPin = ({
  color,
  initials,
  logoUrl,
  selected = false,
  pulsing = false,
  onClick,
  style,
  ariaLabel,
}: MarkerPinProps) => (
  <motion.button
    type="button"
    aria-label={ariaLabel}
    onClick={onClick}
    animate={
      pulsing
        ? {
            scale: [1, 1.08, 1],
            boxShadow: [
              `0 0 0 3px rgba(0,0,0,0.36), 0 0 0 0 ${color}55`,
              `0 0 0 3px rgba(0,0,0,0.36), 0 0 0 14px ${color}00`,
              `0 0 0 3px rgba(0,0,0,0.36), 0 0 0 0 ${color}55`,
            ],
          }
        : { scale: selected ? 1.14 : 1 }
    }
    transition={
      pulsing
        ? { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }
        : { type: 'spring', stiffness: 320, damping: 22 }
    }
    whileHover={onClick ? { scale: 1.16 } : undefined}
    whileTap={onClick ? { scale: 0.96 } : undefined}
    style={{
      width: '2.1rem',
      height: '2.1rem',
      borderRadius: '999px',
      border: `3px solid ${color}`,
      background: '#fff',
      boxShadow: selected
        ? `0 0 0 3px rgba(0,0,0,0.36), 0 0 0 6px ${color}, 0 0 28px ${color}88`
        : '0 0 0 3px rgba(0,0,0,0.36)',
      color: '#050505',
      fontSize: '0.58rem',
      fontWeight: 1000,
      display: 'grid',
      placeItems: 'center',
      cursor: onClick ? 'pointer' : 'default',
      padding: 0,
      ...style,
    }}
  >
    {/* Pin logos are hotlinked from the org's own site, so a dead URL is
        routine and must fall back to the initials rather than the browser's
        broken-image glyph. See OrgLogo. */}
    <OrgLogo
      src={logoUrl}
      alt=""
      fallback={initials}
      style={{
        width: '78%',
        height: '78%',
        objectFit: 'contain',
        display: 'block',
        pointerEvents: 'none',
      }}
    />
  </motion.button>
);

export default MarkerPin;
