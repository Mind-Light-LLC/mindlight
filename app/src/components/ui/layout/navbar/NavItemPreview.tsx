/**
 * NavItemPreview: the wireframe panel on the right of a rich nav dropdown
 * (Product, Resources, Trust). Each item draws a simplified sketch of its own
 * page (previews/*Art.tsx), so hovering or focusing an item shows what is
 * behind it before the visitor clicks.
 *
 * Moving between items blends one sketch into the next: the old one blurs out
 * as the new one rises in, drifting up when the visitor moves down the list
 * and down when they move back up. A rail of dots on the right edge marks the
 * position in the list.
 *
 * Decorative only: the item's label and description already carry the
 * meaning, so the panel is aria-hidden. Under prefers-reduced-motion the
 * sketches swap with no movement and ambient loops stop.
 */
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Suspense, useState } from 'react';
import { NAV_PREVIEWS } from './previews/navPreviews';
import { EASE, ToneProvider } from './previews/tone';

interface NavItemPreviewProps {
  itemId: string;
  label: string;
  /** Position of the item in its dropdown, for the drift direction and rail. */
  index: number;
  count: number;
}

const layerVariants = {
  enter: (dir: number) => ({ opacity: 0, y: dir * 14, filter: 'blur(6px)' }),
  center: { opacity: 1, y: 0, filter: 'blur(0px)' },
  exit: (dir: number) => ({ opacity: 0, y: dir * -10, filter: 'blur(6px)' }),
};

const NavItemPreview = ({ itemId, label, index, count }: NavItemPreviewProps) => {
  const still = useReducedMotion() === true;
  // Derived during render rather than in an effect, so the entering layer
  // already knows which way to drift on its first frame.
  const [last, setLast] = useState({ index, dir: 1 });
  if (last.index !== index) setLast({ index, dir: index > last.index ? 1 : -1 });
  const { dir } = last;

  const spec = NAV_PREVIEWS[itemId];
  const accent = spec?.accent ?? '#D4AF37';
  const glow = spec?.glow ?? 'rgba(212, 175, 55, 0.16)';

  return (
    <div
      aria-hidden="true"
      data-testid={`nav-preview-${itemId}`}
      style={{
        position: 'relative',
        overflow: 'hidden',
        minHeight: 300,
        height: '100%',
        borderRadius: 12,
        border: '1px solid rgba(255,255,255,0.08)',
        background: 'rgba(255,255,255,0.03)',
        fontFamily: '"Manrope", sans-serif',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `radial-gradient(120% 70% at 100% 0%, ${glow}, transparent 70%)`,
          transition: still ? undefined : 'background 0.45s ease',
        }}
      />
      <AnimatePresence initial={false} custom={dir}>
        <motion.div
          key={itemId}
          custom={dir}
          variants={layerVariants}
          initial={still ? false : 'enter'}
          animate="center"
          exit={still ? undefined : 'exit'}
          transition={still ? { duration: 0 } : { duration: 0.42, ease: EASE }}
          style={{
            position: 'absolute',
            inset: 0,
            padding: '14px 18px 14px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {spec ? (
            <ToneProvider value={{ accent: spec.accent, glow: spec.glow, still }}>
              <Suspense fallback={null}>
                <spec.Art label={label} icon={spec.icon} />
              </Suspense>
            </ToneProvider>
          ) : null}
        </motion.div>
      </AnimatePresence>
      <div
        style={{
          position: 'absolute',
          right: 6,
          top: '50%',
          transform: 'translateY(-50%)',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        {Array.from({ length: count }, (_, k) => (
          <span
            key={k}
            style={{
              width: 4,
              height: k === index ? 14 : 4,
              borderRadius: 4,
              background: k === index ? accent : 'rgba(255,255,255,0.14)',
              transition: still ? undefined : 'height 0.3s ease, background 0.3s ease',
            }}
          />
        ))}
      </div>
    </div>
  );
};

export default NavItemPreview;
