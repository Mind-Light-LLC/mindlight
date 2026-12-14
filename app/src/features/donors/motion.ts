import type { Variants } from 'framer-motion';

/**
 * Lighthouse motion vocabulary for the donor portal.
 *
 * Two easings:
 *   HARBOR — quiet productive ease-out (no overshoot) for everyday chrome.
 *   BEAM   — the brand's expressive light-sweep decel for significant items.
 */
export const EASE_HARBOR: [number, number, number, number] = [0.2, 0, 0.38, 0.9];
export const EASE_BEAM: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const DUR = {
  harborFast: 0.09,
  harbor: 0.14,
  beamIn: 0.42,
  beamStagger: 0.045,
  exit: 0.2,
} as const;

// Container that staggers its children like an incoming tide.
export const staggerContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: DUR.beamStagger } },
};

// Expressive entrance for significant items (profile sections, timeline rows, attention cards).
export const tideRise: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: DUR.beamIn, ease: EASE_BEAM } },
  exit: { opacity: 0, y: -8, transition: { duration: DUR.exit, ease: EASE_HARBOR } },
};
