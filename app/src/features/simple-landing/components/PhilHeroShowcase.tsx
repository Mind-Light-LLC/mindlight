import React, { useCallback, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { PhilActionsCard } from './PhilActionsCard';
import { PhilDemoCard } from './PhilDemoCard';
import { PhilReportsCard } from './PhilReportsCard';
import { PhilReadsOrgCard } from './PhilReadsOrgCard';
import { useHeroSearch } from './heroSearchSignal';

/**
 * PhilHeroShowcase plays the three scripted Phil passes one after another in
 * a single spot on the hero, with a soft fade between them: the board report
 * and letters, the staged donor actions, then the program plan. Each card runs
 * its sequence once, calls back, and the showcase cross-fades to the next;
 * then it loops. Reduced motion shows a single static card.
 *
 * Once the visitor types into the search, the loop steps aside for
 * PhilReadsOrgCard, which reads THEIR organization from the search row (the
 * signal arrives through `heroSearchSignal`). Clearing the box brings the
 * loop back.
 *
 * The wrapper owns placement; the cards render as relative glass panels inside
 * it and size themselves off its width (see `philShell`).
 */

/**
 * Where the card sits, which is a different answer on each side of 1024px.
 *
 * `overlay` is the wide-screen form: absolute, bottom right, in the column free
 * beside the slogan. `inline` is the narrow-screen form: in normal flow under
 * the giving-map link, so it can never cover the search field or the link the
 * way a floating card did at 375px. Exactly one is live at any width; both are
 * mounted and each returns null when the viewport is not its own.
 */
export type PhilShowcasePlacement = 'overlay' | 'inline';

const OVERLAY_FITS = '(min-width: 1024px)';

function useOverlayFits(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(OVERLAY_FITS);
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    },
    () => window.matchMedia(OVERLAY_FITS).matches,
    // Server and first hydration paint assume the narrow form, so a phone never
    // flashes the overlay over its own search field.
    () => false,
  );
}

const OVERLAY_STYLE: React.CSSProperties = {
  position: 'absolute',
  zIndex: 2,
  bottom: 'clamp(4rem, 9vh, 6.5rem)',
  right: 'clamp(1rem, 3vw, 2.5rem)',
  // The card is sized against the viewport and everything inside it is sized
  // against the card, so the two can never drift apart.
  //
  // Widened 2026-09-14 from clamp(16.5rem, 21vw, 21rem). At 21vw the passes
  // read as a footnote beside the slogan, and once they started rendering the
  // report page and the staged actions there was not room to read either.
  // 320px at the 1024px floor, 27vw through the laptop band, 456px ceiling:
  // the demonstration is now the second thing on the screen, after the claim.
  width: 'clamp(20rem, 27vw, 28.5rem)',
  maxWidth: 'calc(100vw - 2rem)',
  // Declares the box the scale unit reads. Without this, the `cqw` in --phil-u
  // resolves against the small-viewport fallback and the card stops scaling.
  containerType: 'inline-size',
};

const INLINE_STYLE: React.CSSProperties = {
  position: 'relative',
  zIndex: 2,
  marginTop: 'clamp(1.5rem, 3.5vh, 2.25rem)',
  // Fills the phone column (the hero's own padding is the only margin), and
  // stops at 26rem so a tablet does not get a card wider than the search.
  // Moves with the ratio in philShell: the card reads its unit off its own
  // width, so at 335px on a 375px phone the unit is 15.4px.
  width: '100%',
  maxWidth: '26rem',
  containerType: 'inline-size',
};

const FADE = { duration: 0.6, ease: 'easeInOut' } as const;

export function PhilHeroShowcase({
  placement = 'overlay',
}: {
  placement?: PhilShowcasePlacement;
}): JSX.Element | null {
  const reduced = useReducedMotion();
  const overlayFits = useOverlayFits();
  const [index, setIndex] = useState(0); // 0 = reports, 1 = actions, 2 = plan
  const search = useHeroSearch();

  const advance = useCallback(() => {
    setIndex((i) => (i + 1) % 3);
  }, []);

  if (placement === 'overlay' ? !overlayFits : overlayFits) return null;

  return (
    <div
      aria-label="Phil, the Mindlight agent, at work"
      style={placement === 'overlay' ? OVERLAY_STYLE : INLINE_STYLE}
    >
      {search.status !== 'idle' ? (
        <PhilReadsOrgCard search={search} />
      ) : reduced ? (
        <PhilActionsCard />
      ) : (
        <AnimatePresence mode="wait">
          {index === 0 && (
            <motion.div
              key="reports"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={FADE}
            >
              <PhilReportsCard active onComplete={advance} />
            </motion.div>
          )}
          {index === 1 && (
            <motion.div
              key="actions"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={FADE}
            >
              <PhilActionsCard active onComplete={advance} />
            </motion.div>
          )}
          {index === 2 && (
            <motion.div
              key="demo"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={FADE}
            >
              <PhilDemoCard active onComplete={advance} />
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}
